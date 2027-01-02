// Service layer: every non-interactive sbx call goes through run(), which uses
// execFile with an argv array (no shell) and records the call in the activity log.

import { execFile } from 'node:child_process'
import { existsSync, lstatSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, isAbsolute, join } from 'node:path'
import { DESKTOP_PORT } from '@shared/desktop'
import { type Host, hostOf } from '@shared/i18n'
import { splitMountSpec } from '@shared/mount'
import { NET_MODES, type NetMode, sandboxStarRules } from '@shared/netmode'
import type {
  ActivityEntry,
  Approval,
  CmdResult,
  CreateOptions,
  Health,
  HypervisorState,
  ListResult,
  PolicyLog,
  PolicyMode,
  PolicyRule,
  PortMapping,
  RecreatePlan,
  Sandbox,
  SecretEntry,
  SecretList,
  SetupCheck,
  SetupState,
  UpdateInfo
} from '@shared/types'
import { isNewer } from '@shared/version'
import { DESKTOP_TEMPLATE, freePort } from './desktop'
import { hypervisorCheck } from './hypervisor'
import { mt } from './i18n'
import { savePlanBackup } from './planBackup'
import { repairSocket, sandboxdDir, stuckSocket } from './sockrepair'
import * as v from './validate'

/**
 * Test-only switches (other sbx path, saved diagnose report, fake winget or update) need
 * SBXM_TEST_HOOKS=1 and are switched off for good in the packaged app, so an environment
 * variable can never make an installed copy run a different program.
 */
let hooksAllowed = true
export function allowTestHooks(allowed: boolean): void {
  hooksAllowed = allowed
}
const testHooks = (): boolean => hooksAllowed && process.env.SBXM_TEST_HOOKS === '1'

/** PATH entries that are absolute: a relative one (like ".") would depend on the working folder. */
function pathDirs(): string[] {
  return (process.env.PATH ?? '').split(delimiter).filter((d) => d && isAbsolute(d))
}

const MAX_ENTRIES = 400
const MAX_TEXT = 64 * 1024

export const HOST: Host = hostOf(process.platform)
const localAppData = (): string => process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local')

/**
 * Where Docker's documented installs put sbx: winget per user on Windows, Homebrew on macOS
 * (Apple silicon, then Intel prefix) and the docker-sbx package on Linux. Apps started from
 * Finder or a desktop menu get a short PATH, so these are checked before PATH.
 */
export function sbxCandidates(host: Host = HOST): string[] {
  if (host === 'win') return [join(localAppData(), 'DockerSandboxes', 'bin', 'sbx.exe')]
  if (host === 'mac') return ['/opt/homebrew/bin/sbx', '/usr/local/bin/sbx']
  return ['/usr/bin/sbx', '/usr/local/bin/sbx']
}

/** Then absolute PATH entries (for example the machine-wide MSI on Windows). */
export function resolveSbxPath(): string {
  const override = testHooks() ? process.env.SBXM_SBX_PATH : undefined
  if (override) return override
  const known = sbxCandidates()
  const found = known.find((p) => existsSync(p))
  if (found) return found
  const exe = HOST === 'win' ? 'sbx.exe' : 'sbx'
  for (const dir of pathDirs()) {
    const p = join(dir, exe)
    if (existsSync(p)) return p
  }
  return known[0]
}

/**
 * The package manager that installs and updates Docker Sandboxes here: winget on Windows
 * (an app execution alias in WindowsApps, else PATH), Homebrew on macOS. Linux has none the
 * app runs for you: the documented install needs sudo and Docker's setup script.
 */
/**
 * Whether a program file is there. Windows app execution aliases (winget.exe in WindowsApps) are
 * links that only the system can follow: stat, and with it existsSync, fails with EACCES although
 * the program starts fine. The link itself counts then.
 */
export function present(p: string, lstat: (p: string) => { isSymbolicLink(): boolean; isFile(): boolean } = lstatSync): boolean {
  if (existsSync(p)) return true
  try {
    const s = lstat(p)
    return s.isSymbolicLink() || s.isFile()
  } catch {
    return false
  }
}

export function resolveInstaller(): string | null {
  const override = testHooks() ? process.env.SBXM_INSTALLER_PATH : undefined
  if (override) return present(override) ? override : null
  if (HOST === 'linux') return null
  const known = HOST === 'win' ? [join(localAppData(), 'Microsoft', 'WindowsApps', 'winget.exe')] : ['/opt/homebrew/bin/brew', '/usr/local/bin/brew']
  const found = known.find((p) => present(p))
  if (found) return found
  const exe = HOST === 'win' ? 'winget.exe' : 'brew'
  for (const dir of pathDirs()) {
    const p = join(dir, exe)
    if (present(p)) return p
  }
  return null
}

/**
 * How this sbx can be updated from the app, or null: Homebrew when sbx lives in Homebrew's
 * prefix, apt when it is the docker-sbx package. Windows asks winget instead (see updateCheck).
 */
export function updateManager(sbxPath: string, host: Host = HOST): 'brew' | 'apt' | null {
  if (host === 'mac') {
    const brew = resolveInstaller()
    return brew && sbxPath.startsWith(`${dirname(dirname(brew))}/`) ? 'brew' : null
  }
  if (host === 'linux') {
    return sbxPath === '/usr/bin/sbx' && existsSync('/usr/bin/apt-get') && existsSync('/var/lib/dpkg/info/docker-sbx.list') ? 'apt' : null
  }
  return null
}

/**
 * Environment for sbx, the installers and terminal tabs. On macOS and Linux an app started
 * from the desktop has a short PATH; Homebrew and sbx may need its own folders on it.
 */
export function childEnv(extra: Record<string, string> = {}): Record<string, string> {
  const env = { ...process.env, ...extra } as Record<string, string>
  if (HOST === 'win') return env
  const dirs = (env.PATH ?? '').split(delimiter).filter(Boolean)
  const want = HOST === 'mac' ? ['/opt/homebrew/bin', '/opt/homebrew/sbin', '/usr/local/bin'] : ['/usr/local/bin', '/usr/bin', '/bin']
  for (const d of want) if (!dirs.includes(d)) dirs.push(d)
  env.PATH = dirs.join(delimiter)
  return env
}

const POLICY_MODES: PolicyMode[] = ['balanced', 'allow-all', 'deny-all']

type Listener = (e: ActivityEntry) => void

export class SbxService {
  private path = resolveSbxPath()

  /** Resolved again while sbx is missing, so a fresh installation is picked up without restarting. */
  get sbxPath(): string {
    if (!existsSync(this.path)) this.path = resolveSbxPath()
    return this.path
  }
  /** Where the settings of a sandbox are saved before it is re-created (set by the main process; unset in tests). */
  planBackupDir?: string
  private entries: ActivityEntry[] = []
  private nextId = 1
  private listeners = new Set<Listener>()
  private agentCache: string[] | null = null
  private serviceCache: string[] | null = null

  // ---------- activity log ----------

  onActivity(l: Listener): () => void {
    this.listeners.add(l)
    return () => this.listeners.delete(l)
  }

  activity(): ActivityEntry[] {
    return this.entries
  }

  clearActivity(): void {
    this.entries = []
  }

  record(entry: Omit<ActivityEntry, 'id'>): ActivityEntry {
    const e: ActivityEntry = { ...entry, id: this.nextId++ }
    e.stdout = clip(e.stdout)
    e.stderr = clip(e.stderr)
    this.entries.push(e)
    if (this.entries.length > MAX_ENTRIES) this.entries.splice(0, this.entries.length - MAX_ENTRIES)
    this.emit(e)
    return e
  }

  update(e: ActivityEntry): void {
    this.emit(e)
  }

  private emit(e: ActivityEntry): void {
    for (const l of this.listeners) l(e)
  }

  // ---------- low level ----------

  /** Runs sbx without prompts. See exec for the options. */
  run(args: string[], opts: ExecOptions = {}): Promise<CmdResult> {
    return this.exec(this.sbxPath, ['--no-input', ...args], opts)
  }

  /**
   * Runs a program with an argv array (never a shell) and records it in the activity log.
   * input is written to stdin: secret values travel that way, never in argv or the log.
   * quiet keeps stdout out of the log, for answers that list credentials.
   */
  private exec(file: string, argv: string[], opts: ExecOptions = {}): Promise<CmdResult> {
    const started = Date.now()
    const isSbx = file === this.sbxPath
    return new Promise((resolve) => {
      const child = execFile(
        file,
        argv,
        {
          windowsHide: true,
          maxBuffer: 64 * 1024 * 1024,
          timeout: opts.timeoutMs ?? 0,
          env: childEnv({ NO_COLOR: '1' })
        },
        (err, stdout, stderr) => {
          let code: number | null = 0
          let error: string | undefined
          if (err) {
            const e = err as NodeJS.ErrnoException & { code?: unknown; killed?: boolean }
            if (typeof e.code === 'number') code = e.code
            else {
              code = null
              error = e.code === 'ENOENT' ? mt('sbx.notFoundAt', { path: file }) : e.killed ? mt('sbx.timeout') : e.message
            }
          }
          const res: CmdResult = { ok: !err, code, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') + (error ? `${error}\n` : ''), error }
          this.record({
            ts: new Date(started).toISOString(),
            kind: 'cmd',
            args: isSbx ? argv : [file, ...argv],
            code,
            stdout: opts.quiet ? mt('sbx.redacted') : res.stdout,
            stderr: res.stderr,
            durationMs: Date.now() - started,
            background: !!opts.background
          })
          resolve(res)
        }
      )
      if (opts.input !== undefined) child.stdin?.end(opts.input)
    })
  }

  private async json<T>(args: string[], background = false): Promise<{ ok: boolean; data?: T; error?: string; res: CmdResult }> {
    const res = await this.run(args, { background })
    if (!res.ok) return { ok: false, error: errText(res), res }
    try {
      return { ok: true, data: JSON.parse(res.stdout || 'null') as T, res }
    } catch {
      return { ok: false, error: mt('sbx.notJson'), res }
    }
  }

  // ---------- health + list ----------

  async health(background = false): Promise<Health> {
    if (!existsSync(this.sbxPath)) {
      return { kind: 'missing', sbxPath: this.sbxPath, detail: mt('sbx.missingDetail') }
    }
    const r = await this.json<{ client?: { version?: string }; server?: { state?: string; version?: string } }>(['version', '--json'], background)
    if (!r.ok || !r.data) {
      if (r.res.error) return { kind: 'missing', sbxPath: this.sbxPath, detail: r.res.error }
      const stuck = await stuckSocket(this.stateDir)
      return { kind: 'daemon-down', sbxPath: this.sbxPath, detail: stuck ? mt('sbx.stuckSocket') : (r.error ?? mt('sbx.unknownError')), stuckSocket: stuck }
    }
    if (r.data.server?.state !== 'running') {
      const stuck = await stuckSocket(this.stateDir)
      return {
        kind: 'daemon-down',
        sbxPath: this.sbxPath,
        detail: stuck ? mt('sbx.stuckSocket') : mt('sbx.daemonState', { state: r.data.server?.state ?? mt('sbx.unknown') }),
        stuckSocket: stuck
      }
    }
    return { kind: 'ok', sbxPath: this.sbxPath, version: r.data.client?.version ?? '?' }
  }

  async list(background = false): Promise<ListResult> {
    if (!existsSync(this.sbxPath)) return { health: await this.health(background), sandboxes: [] }
    const r = await this.json<Partial<Sandbox>[]>(['ls', '--json'], background)
    if (!r.ok || !Array.isArray(r.data)) {
      const h = await this.health(background)
      return { health: h.kind === 'ok' ? { kind: 'error', sbxPath: this.sbxPath, detail: r.error ?? mt('sbx.lsFailed') } : h, sandboxes: [] }
    }
    const sandboxes: Sandbox[] = r.data.map((s) => ({
      name: String(s.name ?? ''),
      id: String(s.id ?? ''),
      agent: String(s.agent ?? ''),
      status: String(s.status ?? 'unknown'),
      created_at: s.created_at,
      last_used_at: s.last_used_at,
      workspaces: s.workspaces ?? [],
      mounts: s.mounts ?? [],
      ports: (s.ports as PortMapping[] | undefined) ?? [],
      cpus: typeof s.cpus === 'number' ? s.cpus : undefined,
      memory: s.memory !== undefined && s.memory !== null && s.memory !== '' ? String(s.memory) : undefined
    }))
    sandboxes.sort((a, b) => a.name.localeCompare(b.name))
    return { health: { kind: 'ok', sbxPath: this.sbxPath, version: '' }, sandboxes }
  }

  async statusOf(name: string): Promise<string | null> {
    const l = await this.list(true)
    return l.sandboxes.find((s) => s.name === name)?.status ?? null
  }

  /** Agents named in `sbx create --help`. Only a successful answer is cached, so installing sbx later is picked up. */
  async agents(): Promise<string[]> {
    if (this.agentCache) return this.agentCache
    const list = parseNameList((await this.run(['create', '--help'], { background: true })).stdout, 'Available agents:')
    if (!list.length) return ['claude', 'codex', 'copilot', 'shell']
    this.agentCache = list
    return list
  }

  /** Services `sbx secret set` accepts for local sandboxes (the list before the --cloud section of its help). */
  async secretServices(): Promise<string[]> {
    if (this.serviceCache) return this.serviceCache
    const list = parseNameList((await this.run(['secret', 'set', '--help'], { background: true })).stdout, 'Available services:')
    if (list.length) this.serviceCache = list
    return list
  }

  // ---------- secrets ----------

  /** Stored credentials without their values: sbx shows only masks or an OAuth marker, and even those stay here. */
  async secretList(): Promise<SecretList> {
    const res = await this.run(['secret', 'ls', '--json'], { background: true, quiet: true })
    let data: { secrets?: { scope?: string; type?: string; name?: string; secret?: string }[] } | null = null
    try {
      data = res.ok ? JSON.parse(res.stdout || 'null') : null
    } catch {
      return { ok: false, secrets: [], error: mt('sbx.notJson') }
    }
    if (!res.ok) return { ok: false, secrets: [], error: errText(res) }
    const secrets: SecretEntry[] = (data?.secrets ?? [])
      .filter((s) => s.type === 'service' && typeof s.name === 'string')
      .map((s) => {
        const scope = String(s.scope ?? 'global')
        return {
          service: String(s.name),
          sandbox: scope === 'global' ? undefined : scope.replace(/^sandbox:/, ''),
          oauth: /oauth/i.test(String(s.secret ?? ''))
        }
      })
    return { ok: true, secrets }
  }

  async secretSet(service: unknown, value: unknown, sandbox?: string, replace = false): Promise<CmdResult> {
    const args = ['secret', 'set', v.secretService(service, await this.secretServices())]
    if (sandbox) args.push('--sandbox', v.sandboxName(sandbox))
    if (replace) args.push('--force')
    return this.run(args, { input: v.secretValue(value) })
  }

  async secretRemove(service: unknown, sandbox?: string): Promise<CmdResult> {
    const args = ['secret', 'rm', v.secretService(service, await this.secretServices())]
    if (sandbox) args.push('--sandbox', v.sandboxName(sandbox))
    args.push('--force')
    return this.run(args)
  }

  async templates(): Promise<string[]> {
    const r = await this.json<{ repository?: string; tag?: string }[]>(['template', 'ls', '--json'], true)
    if (!r.ok || !Array.isArray(r.data)) return []
    return r.data
      .filter((t) => t.repository && t.tag && t.tag !== '<none>')
      .map((t) => `${String(t.repository).replace(/^docker\.io\/library\//, '')}:${t.tag}`)
  }

  // ---------- lifecycle ----------

  inspect(name: string) {
    return this.json<Record<string, unknown>>(['inspect', v.sandboxName(name), '--json']).then((r) => ({ ...r.res, data: r.data, ok: r.ok }))
  }

  start(name: string): Promise<CmdResult> {
    return this.run(['run', '--name', v.sandboxName(name), '-d'])
  }

  stop(name: string): Promise<CmdResult> {
    return this.run(['stop', v.sandboxName(name)])
  }

  remove(name: string): Promise<CmdResult> {
    return this.run(['rm', v.sandboxName(name), '--force'])
  }

  async create(o: CreateOptions): Promise<CmdResult> {
    if (o.desktop) return this.createDesktop(o)
    const args = ['create', '--name', v.sandboxName(o.name), '--no-progress']
    const c = v.cpus(o.cpus)
    if (c !== undefined) args.push('--cpus', String(c))
    const m = v.memory(o.memory)
    if (m) args.push('--memory', m)
    for (const p of o.ports ?? []) if (p.trim()) args.push('--publish', v.portSpec(p))
    const t = v.template(o.template)
    if (t) args.push('--template', t)
    args.push(v.agentName(o.agent, await this.agents()))
    if (o.workspace) args.push(v.workspace(o.workspace))
    for (const w of o.extraWorkspaces ?? []) {
      if (!w.trim()) continue
      if (!o.workspace) throw new v.ValidationError(mt('v.extraNeedsMain'))
      args.push(v.extraWorkspace(w))
    }
    return this.run(args, { timeoutMs: 15 * 60 * 1000 })
  }

  /**
   * A desktop sandbox: always the shell agent and the desktop template, with noVNC published on a
   * free port of 127.0.0.1. Other ports, workspaces and limits work as usual.
   */
  private async createDesktop(o: CreateOptions): Promise<CmdResult> {
    const ports = (o.ports ?? []).filter((p) => p.trim())
    const port = await freePort()
    return this.create({ ...o, desktop: false, agent: 'shell', template: DESKTOP_TEMPLATE, ports: [...ports, `127.0.0.1:${port}:${DESKTOP_PORT}`] })
  }

  /** First-run checks: is sbx installed, signed in, policy initialized … (from `sbx diagnose --json`). */
  async setupCheck(): Promise<SetupState> {
    const fakeHv = testHooks() ? (process.env.SBXM_FAKE_HYPERVISOR as HypervisorState | undefined) : undefined
    const hypervisor = HOST === 'win' ? (fakeHv ?? (await hypervisorCheck())) : undefined
    const base = { sbxPath: this.sbxPath, installer: resolveInstaller(), ...(hypervisor ? { hypervisor } : {}) }
    if (!existsSync(base.sbxPath)) return { ...base, sbxFound: false, checks: [] }
    let text: string
    const fake = testHooks() ? process.env.SBXM_DIAG_FILE : undefined
    if (fake) {
      // Test hook: read a saved diagnose report instead of asking sbx.
      text = readFileSync(fake, 'utf8')
    } else {
      const r = await this.run(['diagnose', '--format', 'json'], { timeoutMs: 120000 })
      text = r.stdout
      if (!text.trim()) return { ...base, sbxFound: true, checks: [], error: errText(r) }
    }
    try {
      const j = JSON.parse(text) as { checks?: SetupCheck[] }
      return { ...base, sbxFound: true, checks: Array.isArray(j.checks) ? j.checks : [] }
    } catch {
      return { ...base, sbxFound: true, checks: [], error: mt('sbx.diagNotJson') }
    }
  }

  /** One-time setup of the global network policy; refused when a policy already exists. */
  async policyInit(mode: unknown): Promise<CmdResult> {
    if (!POLICY_MODES.includes(mode as PolicyMode)) throw new v.ValidationError(mt('v.policyMode'))
    if (testHooks() && process.env.SBXM_DIAG_FILE) throw new v.ValidationError(mt('sbx.testMode'))
    const state = await this.setupCheck()
    const check = state.checks.find((c) => c.id === 'global-network-policy')
    if (!check) throw new v.ValidationError(mt('sbx.noPolicyStatus'))
    if (check.status === 'pass') throw new v.ValidationError(mt('sbx.policyExists', { message: check.message }))
    return this.run(['policy', 'init', mode as PolicyMode])
  }

  diagnose(): Promise<CmdResult> {
    return this.run(['diagnose'], { timeoutMs: 120000 })
  }

  private get stateDir(): string | null {
    return sandboxdDir(process.env, testHooks())
  }

  /** See sockrepair.ts. Only while the daemon is down and its last start failed on the socket file. */
  async repairSocket(): Promise<CmdResult> {
    const dir = this.stateDir
    const h = await this.health(true)
    if (!dir || h.kind !== 'daemon-down' || !h.stuckSocket) throw new v.ValidationError(mt('sbx.stuckSocketNone'))
    const started = Date.now()
    const entry = this.record({
      ts: new Date().toISOString(),
      kind: 'cmd',
      args: [mt('sbx.repairLabel')],
      code: null,
      stdout: '',
      stderr: '',
      durationMs: 0,
      background: false,
      running: true
    })
    try {
      const parked = await repairSocket(dir)
      entry.code = 0
      entry.stdout = mt('sbx.repairDone', { dir: parked })
    } catch (err) {
      entry.code = 1
      entry.stderr = err instanceof Error ? err.message : String(err)
      return { ok: false, code: 1, stdout: '', stderr: entry.stderr, error: mt('sbx.repairFailed', { error: entry.stderr }) }
    } finally {
      entry.running = false
      entry.durationMs = Date.now() - started
      this.update(entry)
    }
    return this.daemonStart()
  }

  daemonStart(): Promise<CmdResult> {
    return this.run(['daemon', 'start', '--detach'], { timeoutMs: 120000 })
  }

  daemonRestart(): Promise<CmdResult> {
    return this.run(['daemon', 'restart'], { timeoutMs: 120000 })
  }

  /** Signs out of Docker. sbx stops all running local sandboxes first. */
  logout(): Promise<CmdResult> {
    return this.run(['logout', '--yes'], { timeoutMs: 120000 })
  }

  /** Collects what `inspect`, `ls`, `port ls` and `policy ls` say about a sandbox. */
  async recreatePlan(name: string): Promise<{ ok: boolean; plan?: RecreatePlan; error?: string }> {
    v.sandboxName(name)
    // biome-ignore lint/suspicious/noExplicitAny: `sbx inspect --json` has no published schema; fields are read defensively below.
    const ins = await this.json<Record<string, any>>(['inspect', name, '--json'])
    if (!ins.ok || !ins.data) return { ok: false, error: ins.error }
    const lst = await this.list()
    const sb = lst.sandboxes.find((s) => s.name === name)
    if (!sb) return { ok: false, error: mt('sbx.notInLs') }
    const d = ins.data
    const notes: string[] = []

    const mounts: { host_path: string; container_target: string; read_only: boolean }[] = d.host_mounts ?? []
    const ws = sb.workspaces.length ? sb.workspaces : d.workspace ? [String(d.workspace)] : []
    // sbx ls lists extra workspaces as PATH[:TARGET][:ro]; look the host path up in inspect.host_mounts.
    const mountSpec = (entry: string, primary: boolean): string => {
      const { host } = splitMountSpec(entry)
      const isWin = /^[A-Za-z]:/.test(host)
      const m = mounts.find((x) => (isWin ? x.host_path.toLowerCase() === host.toLowerCase() : x.host_path === host))
      if (!m) return primary ? host : entry
      const def = defaultTarget(host)
      let spec = host
      if (!primary && m.container_target && m.container_target !== def) spec += `:${m.container_target}`
      if (!primary && m.read_only) spec += ':ro'
      if (primary && (m.read_only || (m.container_target && m.container_target !== def))) {
        notes.push(mt('plan.primaryMount', { target: m.container_target, ro: m.read_only ? mt('plan.readOnly') : '' }))
      }
      return spec
    }

    const ports = sb.ports.map((p) => {
      const proto = p.protocol && p.protocol !== 'tcp4' ? `/${p.protocol}` : ''
      const ip = p.host_ip && p.host_ip !== '127.0.0.1' && p.host_ip !== '::1' ? (p.host_ip.includes(':') ? `[${p.host_ip}]:` : `${p.host_ip}:`) : ''
      return p.host_port ? `${ip}${p.host_port}:${p.sandbox_port}${proto}` : `${p.sandbox_port}${proto}`
    })

    const pol = await this.policyList(name)
    const rules = pol.rules
      .filter(
        (r) =>
          r.scope === `sandbox:${name}` &&
          r.resource_type === 'network' &&
          r.provenance?.created_via === 'added' &&
          (r.decision === 'allow' || r.decision === 'deny')
      )
      .map((r) => ({ decision: r.decision as 'allow' | 'deny', resources: r.resources.join(',') }))

    if (sb.cpus === undefined || sb.memory === undefined) {
      notes.push(mt('plan.cpuMem'))
    }
    notes.push(mt('plan.notCarried'))
    if (Array.isArray(d.kits) && d.kits.length > 1) notes.push(mt('plan.kits', { n: d.kits.length }))
    if (rules.length) notes.push(mt('plan.rules', { n: rules.length }))
    const own = (await this.secretList()).secrets.filter((s) => s.sandbox === name).map((s) => s.service)
    if (own.length) notes.push(mt('plan.secrets', { services: own.join(', ') }))

    return {
      ok: true,
      plan: {
        create: {
          name,
          agent: String(d.agent ?? sb.agent),
          workspace: ws[0] ? mountSpec(ws[0], true) : undefined,
          extraWorkspaces: ws.slice(1).map((w) => mountSpec(w, false)),
          ports,
          cpus: sb.cpus,
          memory: sb.memory,
          template: undefined
        },
        rules,
        notes
      }
    }
  }

  /** Checks a plan, also one read from a file, before anything is created or deleted. */
  async validatePlan(plan: RecreatePlan): Promise<void> {
    const c = plan?.create
    if (!c || typeof c !== 'object' || !Array.isArray(c.extraWorkspaces) || !Array.isArray(c.ports) || !Array.isArray(plan.rules)) {
      throw new v.ValidationError(mt('v.planShape'))
    }
    v.sandboxName(c.name)
    v.agentName(c.agent, await this.agents())
    if (c.workspace) v.workspace(c.workspace)
    for (const w of c.extraWorkspaces) v.extraWorkspace(w)
    for (const p of c.ports) v.portSpec(p)
    v.cpus(c.cpus)
    v.memory(c.memory)
    v.template(c.template)
    for (const r of plan.rules) {
      if (!r || typeof r !== 'object') throw new v.ValidationError(mt('v.planShape'))
      v.decision(r.decision)
      v.resources(r.resources)
    }
  }

  /** The hand-made sandbox rules of a plan, added one by one; stops at the first one that fails. */
  private async applyRules(name: string, plan: RecreatePlan, done: CmdResult): Promise<CmdResult> {
    let out = done.stdout
    for (const r of plan.rules) {
      const pr = await this.policyAdd(r.decision, r.resources, name)
      out += pr.stdout
      if (!pr.ok) return { ...pr, stdout: out, stderr: `${mt('recreate.ruleFailed', { rule: `${r.decision} ${r.resources}` })}\n${pr.stderr}` }
    }
    return { ...done, stdout: out }
  }

  /** Creates a sandbox from a plan (one the user exported earlier); an existing name is never touched. */
  async createFromPlan(plan: RecreatePlan): Promise<CmdResult> {
    await this.validatePlan(plan)
    const lst = await this.list()
    if (lst.sandboxes.some((s) => s.name === plan.create.name)) {
      return {
        ok: false,
        code: null,
        stdout: '',
        stderr: mt('import.exists', { name: plan.create.name }),
        error: mt('import.exists', { name: plan.create.name })
      }
    }
    const cr = await this.create(plan.create)
    return cr.ok ? this.applyRules(plan.create.name, plan, cr) : cr
  }

  async recreate(name: string, plan: RecreatePlan): Promise<CmdResult> {
    v.sandboxName(name)
    if (plan?.create?.name !== name) throw new v.ValidationError(mt('v.planName'))
    // Validate everything before deleting anything.
    await this.validatePlan(plan)

    // The settings go to disk first: if `sbx create` fails after the delete, they are not lost.
    const backup = this.planBackupDir ? savePlanBackup(this.planBackupDir, plan) : null
    const rm = await this.remove(name)
    if (!rm.ok) return { ...rm, stderr: `${mt('recreate.rmFailed')}\n${rm.stderr}` }
    const cr = await this.create(plan.create)
    if (!cr.ok) {
      const saved = backup ? `\n${mt('recreate.backupSaved', { path: backup })}` : ''
      return { ...cr, stderr: `${mt('recreate.createFailed')}\n${cr.stderr}${saved}` }
    }
    return this.applyRules(name, plan, cr)
  }

  // ---------- updates ----------

  /**
   * Whether a newer Docker Sandboxes is available. sbx has no update command or notice of its
   * own. On Windows winget (which installs it) knows the latest version; on macOS and Linux the
   * latest release on Docker's GitHub (docker/sbx-releases) is compared with `sbx version`.
   * Read-only: nothing is installed here, and no agreement is accepted on the user's behalf.
   */
  async updateCheck(latestRelease?: () => Promise<string | null>): Promise<UpdateInfo> {
    const checkedAt = new Date().toISOString()
    const h = await this.health(true)
    const current = h.kind === 'ok' ? h.version.replace(/^v/, '') : undefined
    if (h.kind === 'missing') return { state: 'unknown', checkedAt, error: h.detail }
    const fake = testHooks() ? process.env.SBXM_FAKE_UPDATE : undefined
    if (fake !== undefined) {
      return fake ? { state: 'available', current, latest: fake, checkedAt, managed: true } : { state: 'current', current, checkedAt, managed: true }
    }
    if (HOST !== 'win') {
      const managed = updateManager(this.sbxPath) !== null
      try {
        const latest = latestRelease ? await latestRelease() : null
        if (!latest || !current) return { state: 'unknown', current, checkedAt, managed, error: latest ? undefined : mt('sbx.noRelease') }
        return isNewer(latest, current) ? { state: 'available', current, latest, checkedAt, managed } : { state: 'current', current, checkedAt, managed }
      } catch (e) {
        return { state: 'unknown', current, checkedAt, managed, error: e instanceof Error ? e.message : String(e) }
      }
    }
    const winget = resolveInstaller()
    if (!winget) return { state: 'unmanaged', current, checkedAt }
    const flags = ['--id', 'Docker.sbx', '--exact', '--disable-interactivity']
    const opts = { background: true, timeoutMs: 90_000 }
    const installed = await this.exec(winget, ['list', ...flags], opts)
    if (!hasPackageLine(installed.stdout)) {
      // Only "no package found" means sbx came from elsewhere; any other failure of winget
      // (sources busy or broken, timeout) says nothing about how sbx was installed.
      return wingetNotFound(installed) ? { state: 'unmanaged', current, checkedAt } : { state: 'unknown', current, checkedAt, error: errText(installed) }
    }
    const up = await this.exec(winget, ['list', ...flags, '--upgrade-available'], opts)
    const latest = parseUpgrade(up.stdout)
    if (latest) return { state: 'available', current, latest, checkedAt, managed: true }
    // Up to date: winget finds no package with an upgrade and says so with its not-found code.
    if (wingetNotFound(up)) return { state: 'current', current, checkedAt, managed: true }
    return { state: 'unknown', current, checkedAt, error: errText(up) }
  }

  // ---------- policies ----------

  async policyList(sandbox?: string): Promise<{ ok: boolean; rules: PolicyRule[]; error?: string }> {
    const args = ['policy', 'ls']
    if (sandbox) args.push(v.sandboxName(sandbox))
    args.push('--json')
    const r = await this.json<{ rules?: PolicyRule[] }>(args)
    return { ok: r.ok, rules: r.data?.rules ?? [], error: r.error }
  }

  policyAdd(decision: 'allow' | 'deny', resources: string, sandbox?: string): Promise<CmdResult> {
    const args = ['policy', v.decision(decision), 'network']
    if (sandbox) args.push('--sandbox', v.sandboxName(sandbox))
    args.push(v.resources(resources))
    return this.run(args)
  }

  /**
   * Sets the network mode of one sandbox. Only ever touches this sandbox's own `**` rules, and only locally
   * added ones; every sbx call carries --sandbox, so nothing here can reach the global policy. The opposite rule
   * is removed first, because sbx refuses a block next to an allow for the same hosts.
   */
  async sandboxNetMode(nameIn: unknown, mode: unknown): Promise<CmdResult> {
    const name = v.sandboxName(nameIn)
    if (!NET_MODES.includes(mode as NetMode)) throw new v.ValidationError(mt('v.netMode'))
    const want = mode as NetMode
    const list = await this.policyList(name)
    if (!list.ok) return { ok: false, code: null, stdout: '', stderr: list.error ?? '', error: list.error }
    const star = sandboxStarRules(list.rules, name)
    const keep = want === 'global' ? undefined : star.find((r) => r.decision === want)
    // Everything that is not the wanted rule goes: the opposite rule, and doubles.
    for (const r of star) {
      if (r === keep) continue
      const rm = await this.policyRemove(r.id, name)
      if (!rm.ok) return rm
    }
    if (want === 'global' || keep) return { ok: true, code: 0, stdout: '', stderr: '' }
    const add = await this.run(
      want === 'allow' ? ['policy', 'allow', 'network', '--sandbox', name, '**'] : ['policy', 'deny', 'network', '--sandbox', name, '**']
    )
    if (!add.ok) return { ...add, stderr: `${mt('sbx.netModeFellBack')}\n${add.stderr}`.trim() }
    return add
  }

  policyRemove(id: string, sandbox?: string): Promise<CmdResult> {
    const args = ['policy', 'rm', 'network', '--id', v.id(id), '--force']
    if (sandbox) args.push('--sandbox', v.sandboxName(sandbox))
    return this.run(args)
  }

  async policyLog(sandbox?: string): Promise<{ ok: boolean; log: PolicyLog; error?: string }> {
    const args = ['policy', 'log']
    if (sandbox) args.push(v.sandboxName(sandbox))
    args.push('--json', '--limit', '200')
    const r = await this.json<PolicyLog>(args)
    return { ok: r.ok, log: { allowed: r.data?.allowed ?? [], blocked: r.data?.blocked ?? [] }, error: r.error }
  }

  /** background: polled for notifications, so it stays out of the activity log's foreground view. */
  async approvals(background = false): Promise<{ ok: boolean; approvals: Approval[]; error?: string }> {
    const r = await this.json<Approval[]>(['policy', 'approval', 'ls', '--json'], background)
    return { ok: r.ok, approvals: Array.isArray(r.data) ? r.data : [], error: r.error }
  }

  approvalRespond(id: string, option: string): Promise<CmdResult> {
    return this.run(['policy', 'approval', 'respond', v.id(id), '--option', v.id(option)])
  }

  // ---------- ports ----------

  async portList(name: string): Promise<{ ok: boolean; ports: PortMapping[]; error?: string }> {
    const r = await this.json<PortMapping[]>(['port', 'ls', v.sandboxName(name), '--json'])
    return { ok: r.ok, ports: Array.isArray(r.data) ? r.data : [], error: r.error }
  }

  portPublish(name: string, spec: string): Promise<CmdResult> {
    return this.run(['port', 'publish', v.sandboxName(name), v.portSpec(spec)])
  }

  portUnpublish(name: string, spec: string): Promise<CmdResult> {
    return this.run(['port', 'unpublish', v.sandboxName(name), v.portSpec(spec)])
  }
}

interface ExecOptions {
  background?: boolean
  timeoutMs?: number
  input?: string
  quiet?: boolean
}

/** winget's exit code APPINSTALLER_CLI_ERROR_NO_APPLICATIONS_FOUND (0x8A150014), signed or not. */
const WINGET_NO_APPLICATIONS_FOUND = 0x8a150014

export function wingetNotFound(r: { ok: boolean; code: number | null }): boolean {
  if (r.ok) return true
  return r.code !== null && r.code >>> 0 === WINGET_NO_APPLICATIONS_FOUND
}

const hasPackageLine = (out: string): boolean => /(^|\s)Docker\.sbx(\s|$)/im.test(out)

/**
 * The available version from `winget list --upgrade-available` for Docker.sbx, or null.
 * The table is localized, so only the row is used: its version columns are installed, then available.
 */
export function parseUpgrade(out: string): string | null {
  const line = out.split(/\r?\n/).find((l) => /(^|\s)Docker\.sbx(\s|$)/i.test(l))
  const versions = line?.match(/\b\d+(?:\.\d+)+\b/g) ?? []
  return versions.length >= 2 ? versions[versions.length - 1] : null
}

/** Reads "Label: a, b, c" from help text. */
export function parseNameList(text: string, label: string): string[] {
  const i = text.indexOf(label)
  if (i < 0) return []
  return text
    .slice(i + label.length)
    .split('\n')[0]
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[a-z0-9][a-z0-9-]*$/.test(s))
}

function clip(s: string): string {
  return s.length > MAX_TEXT ? `${s.slice(0, MAX_TEXT)}\n${mt('sbx.truncated', { n: s.length - MAX_TEXT })}` : s
}

export function errText(r: CmdResult): string {
  return (r.stderr || r.stdout || r.error || mt('sbx.exitCode', { code: String(r.code) })).trim()
}

/** sbx mounts C:\foo\bar at /c/foo/bar unless a target is given; on macOS and Linux at the same path. */
export function defaultTarget(host: string): string {
  const m = /^([A-Za-z]):[\\/](.*)$/.exec(host)
  if (!m) return host
  return `/${m[1].toLowerCase()}/${m[2].replace(/\\/g, '/')}`.replace(/\/$/, '')
}
