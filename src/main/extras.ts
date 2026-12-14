// Files, changes, storage and MCP servers. Everything goes through sbx with an argv array:
// git runs inside the sandbox (sbx exec), so hooks or filters an agent puts into a repository
// never run on the host.

import { existsSync, statSync } from 'node:fs'
import { posix } from 'node:path'
import { parseDfSandboxes, type StorageSandbox } from '@shared/storage'
import type { ChangedFile, ChangesResult, CmdResult, FileEntry, FileListResult, McpServer, NamedList } from '@shared/types'
import { mt } from './i18n'
import { errText, type SbxService } from './sbx'
import * as v from './validate'

const MAX_DIFF = 2 * 1024 * 1024

/** Absolute path inside the sandbox (Linux). Normalized; no NUL, no line breaks. */
export function sandboxPath(p: unknown): string {
  if (typeof p !== 'string' || !p.startsWith('/') || p.length > 4096 || /[\0\r\n]/.test(p)) throw new v.ValidationError(mt('v.sandboxPath'))
  const n = posix.normalize(p)
  return n.length > 1 ? n.replace(/\/+$/, '') : n
}

/** A path relative to the repository root as git prints it: no .., not absolute, not a flag. */
export function repoPath(p: unknown): string {
  if (typeof p !== 'string' || !p || p.length > 4096 || /[\0\r\n]/.test(p) || p.startsWith('/') || p.startsWith('-')) {
    throw new v.ValidationError(mt('v.repoPath'))
  }
  if (p.split('/').some((s) => s === '..')) throw new v.ValidationError(mt('v.repoPath'))
  return p
}

/** Host file or folder to copy into a sandbox: absolute, existing, no network path. */
export function hostSource(p: unknown): string {
  if (typeof p !== 'string' || !p.trim()) throw new v.ValidationError(mt('v.hostSource'))
  const shape = v.hostPathShape(p)
  if (shape === 'unc') throw new v.ValidationError(mt('v.noUnc', { path: p }))
  if (shape !== 'ok' || p.startsWith('-') || !existsSync(p)) throw new v.ValidationError(mt('v.hostSource'))
  statSync(p)
  return p
}

/** Names of MCP servers and volumes as sbx prints them. */
export function simpleName(p: unknown): string {
  if (typeof p !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(p)) throw new v.ValidationError(mt('v.simpleName'))
  return p
}

/** MCP server address: an https URL or a Docker Hardened Image reference (dhi.io/…). */
export function mcpUrl(p: unknown): string {
  if (typeof p !== 'string') throw new v.ValidationError(mt('v.mcpUrl'))
  const s = p.trim()
  if (/^dhi\.io\/[A-Za-z0-9._/-]+(:[A-Za-z0-9._-]+)?$/.test(s)) return s
  try {
    const u = new URL(s)
    if (u.protocol === 'https:' && !u.username && !u.password && !/\s/.test(s)) return s
  } catch {
    /* falls through */
  }
  throw new v.ValidationError(mt('v.mcpUrl'))
}

/** Name of the secret that holds the local gateway's token (stored by sbx as mcp:<name>:gw-token). */
export const GATEWAY_SECRET = 'gw-token'

/** Port of the local MCP gateway on this PC (loopback only). */
export function gatewayPort(p: unknown): number {
  if (typeof p !== 'number' || !Number.isInteger(p) || p < 1024 || p > 65535) throw new v.ValidationError(mt('v.gatewayPort'))
  return p
}

/**
 * The one place where plain http is allowed: the local gateway on 127.0.0.1. The address is built here from
 * the port, never taken from the window, so no other http address can get through this path.
 */
export function gatewayUrl(port: unknown): string {
  return `http://127.0.0.1:${gatewayPort(port)}/mcp`
}

/** The sandbox side of an `sbx ls` mount entry HOST:TARGET[:ro]. */
export function mountTarget(entry: string | undefined): string | null {
  if (!entry) return null
  const e = entry.replace(/:ro$/i, '')
  const i = e.lastIndexOf(':/')
  return i > 1 ? e.slice(i + 1) : null
}

/** `ls -1Ap` output: one name per line, folders end with a slash. */
export function parseLs(out: string): FileEntry[] {
  return out
    .split('\n')
    .map((l) => l.replace(/\r$/, ''))
    .filter((l) => l && l !== './' && l !== '../')
    .map((l) => (l.endsWith('/') ? { name: l.slice(0, -1), dir: true } : { name: l, dir: false }))
    .sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1))
}

/** `git status --porcelain=v1 -z --branch`: the branch line, then XY PATH entries (renames carry the old path next). */
export function parseStatus(out: string): { branch?: string; files: ChangedFile[] } {
  const parts = out.split('\0')
  const files: ChangedFile[] = []
  let branch: string | undefined
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]
    if (!p) continue
    if (p.startsWith('## ')) {
      branch = p
        .slice(3)
        .split('...')[0]
        .replace(/^No commits yet on /, '')
      continue
    }
    const xy = p.slice(0, 2)
    const path = p.slice(3)
    if (xy[0] === 'R' || xy[0] === 'C') i++ // the old name follows
    files.push({ path, status: xy, untracked: xy === '??' })
  }
  return { branch, files }
}

/** Reads list output defensively: JSON array or {items:[…]} of objects with a name, else one name per line. */
export function parseNamed(json: string | null, quiet: string | null): NamedList[] {
  if (json) {
    try {
      const j = JSON.parse(json) as unknown
      const arr = Array.isArray(j) ? j : j && typeof j === 'object' ? (Object.values(j).find((x) => Array.isArray(x)) as unknown[] | undefined) : undefined
      if (Array.isArray(arr)) {
        return arr
          .map((x) => {
            if (typeof x === 'string') return { name: x, detail: '' }
            if (!x || typeof x !== 'object') return null
            const o = x as Record<string, unknown>
            const name = String(o.name ?? o.Name ?? o.id ?? '')
            if (!name) return null
            const detail = ['url', 'type', 'sandbox', 'size', 'status', 'transport', 'mode']
              .map((k) => o[k] ?? o[k[0].toUpperCase() + k.slice(1)])
              .filter((x) => typeof x === 'string' || typeof x === 'number')
              .join(' · ')
            return { name, detail }
          })
          .filter((x): x is NamedList => !!x)
      }
    } catch {
      /* fall back to the quiet list */
    }
  }
  return (quiet ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((name) => ({ name, detail: '' }))
}

export class Extras {
  constructor(private sbx: SbxService) {}

  private exec(name: string, argv: string[], opts: { background?: boolean; timeoutMs?: number } = {}): Promise<CmdResult> {
    return this.sbx.run(['exec', v.sandboxName(name), ...argv], { background: opts.background ?? true, timeoutMs: opts.timeoutMs ?? 60000 })
  }

  private async needRunning(name: string): Promise<string | null> {
    const s = await this.sbx.statusOf(name)
    if (s === null) return mt('pty.noSandbox', { name })
    return s === 'running' ? null : mt('extras.notRunning')
  }

  /** The folder the agent works in: the primary workspace as seen inside the sandbox. */
  async workdir(name: string): Promise<string | null> {
    // sbx ls lists the primary workspace first, as HOST:TARGET.
    const sb = (await this.sbx.list(true)).sandboxes.find((x) => x.name === name)
    const target = mountTarget(sb?.mounts?.[0])
    if (target) return target
    // biome-ignore lint/suspicious/noExplicitAny: `sbx inspect --json` has no published schema.
    const r = (await this.sbx.inspect(name)) as CmdResult & { data?: Record<string, any> }
    const d = r.data
    const dir = d?.effective_working_dir || d?.working_dir || d?.host_mounts?.[0]?.container_target
    return typeof dir === 'string' && dir.startsWith('/') ? dir : null
  }

  // ---------- files ----------

  async list(name: string, dir: unknown): Promise<FileListResult> {
    const notRunning = await this.needRunning(name)
    const path = dir === '' || dir === undefined ? ((await this.workdir(name)) ?? '/') : sandboxPath(dir)
    if (notRunning) return { ok: false, path, entries: [], error: notRunning }
    const r = await this.exec(name, ['ls', '-1Ap', '--', path])
    if (!r.ok) return { ok: false, path, entries: [], error: errText(r) }
    return { ok: true, path, entries: parseLs(r.stdout) }
  }

  async upload(name: string, sources: unknown, destDir: unknown): Promise<CmdResult[]> {
    if (!Array.isArray(sources) || sources.length === 0 || sources.length > 200) throw new v.ValidationError(mt('v.hostSource'))
    const dest = sandboxPath(destDir)
    const target = `${v.sandboxName(name)}:${dest === '/' ? '/' : `${dest}/`}`
    // Check every source first: one bad path must not throw away the results of the files already copied.
    const paths = sources.map(hostSource)
    const results: CmdResult[] = []
    for (const p of paths) results.push(await this.sbx.run(['cp', p, target], { timeoutMs: 30 * 60 * 1000 }))
    return results
  }

  download(name: string, path: unknown, destDir: string): Promise<CmdResult> {
    return this.sbx.run(['cp', `${v.sandboxName(name)}:${sandboxPath(path)}`, destDir], { timeoutMs: 30 * 60 * 1000 })
  }

  // ---------- changes (git inside the sandbox) ----------

  private git(name: string, dir: string, args: string[]): Promise<CmdResult> {
    // safe.directory: the mounted folder belongs to the host user, not to the sandbox user.
    return this.exec(name, ['git', '-C', dir, '-c', 'safe.directory=*', '-c', 'core.quotepath=off', ...args])
  }

  async changes(name: string): Promise<ChangesResult> {
    const notRunning = await this.needRunning(name)
    if (notRunning) return { ok: false, files: [], error: notRunning, notRunning: true }
    const dir = await this.workdir(name)
    if (!dir) return { ok: false, files: [], error: mt('extras.noWorkdir') }
    const r = await this.git(name, dir, ['status', '--porcelain=v1', '-z', '--branch', '-uall'])
    if (!r.ok) {
      const text = errText(r)
      if (/not a git repository/i.test(text)) return { ok: false, dir, files: [], notRepo: true, error: text }
      if (/executable file not found|git: not found|command not found/i.test(text)) return { ok: false, dir, files: [], error: mt('extras.noGit') }
      return { ok: false, dir, files: [], error: text }
    }
    return { ok: true, dir, ...parseStatus(r.stdout) }
  }

  async diff(name: string, file: unknown, untracked: unknown): Promise<{ ok: boolean; diff: string; truncated?: boolean; error?: string }> {
    const dir = await this.workdir(name)
    if (!dir) return { ok: false, diff: '', error: mt('extras.noWorkdir') }
    const f = repoPath(file)
    const base = ['--no-pager', 'diff', '--no-color', '--no-ext-diff', '--no-textconv']
    let r: CmdResult
    if (untracked === true) {
      // Exit code 1 means "files differ", which is always the case for a new file.
      r = await this.git(name, dir, [...base, '--no-index', '--', '/dev/null', f])
      if (r.code === 1) r = { ...r, ok: true }
    } else {
      r = await this.git(name, dir, [...base, 'HEAD', '--', f])
      // A repository without commits has no HEAD: show what is staged.
      if (!r.ok && /bad revision|unknown revision|ambiguous argument 'HEAD'/i.test(errText(r))) r = await this.git(name, dir, [...base, '--cached', '--', f])
    }
    if (!r.ok) return { ok: false, diff: '', error: errText(r) }
    const truncated = r.stdout.length > MAX_DIFF
    return { ok: true, diff: truncated ? r.stdout.slice(0, MAX_DIFF) : r.stdout, truncated }
  }

  // ---------- storage ----------

  async storage(): Promise<{ ok: boolean; text: string; sandboxes?: StorageSandbox[]; error?: string }> {
    const r = await this.sbx.run(['df'], { background: true, timeoutMs: 120000 })
    if (!r.ok) return { ok: false, text: '', error: errText(r) }
    // The size of each sandbox only comes with the JSON form; the page works without it.
    const j = await this.sbx.run(['df', '--format', 'json'], { background: true, timeoutMs: 120000 })
    return { ok: true, text: r.stdout.trimEnd(), sandboxes: j.ok ? parseDfSandboxes(j.stdout) : [] }
  }

  async volumes(): Promise<{ ok: boolean; volumes: NamedList[]; error?: string }> {
    const j = await this.sbx.run(['volume', 'ls', '--json'], { background: true })
    if (j.ok) return { ok: true, volumes: parseNamed(j.stdout, null) }
    const q = await this.sbx.run(['volume', 'ls', '-q'], { background: true })
    return q.ok ? { ok: true, volumes: parseNamed(null, q.stdout) } : { ok: false, volumes: [], error: errText(q) }
  }

  volumeRemove(name: unknown): Promise<CmdResult> {
    return this.sbx.run(['volume', 'rm', simpleName(name), '--force'])
  }

  // ---------- MCP servers ----------

  async mcpList(): Promise<{ ok: boolean; servers: McpServer[]; error?: string }> {
    const j = await this.sbx.run(['mcp', 'ls', '--json'], { background: true })
    if (j.ok) return { ok: true, servers: parseNamed(j.stdout, null) }
    const q = await this.sbx.run(['mcp', 'ls', '-q'], { background: true })
    return q.ok ? { ok: true, servers: parseNamed(null, q.stdout) } : { ok: false, servers: [], error: errText(q) }
  }

  async mcpRemove(name: unknown): Promise<CmdResult> {
    const n = simpleName(name)
    const r = await this.sbx.run(['mcp', 'rm', n, '--force'])
    // sbx keeps the header token of a local gateway as secrets (mcp:<name>:gw-token and its :endpoint entry)
    // after the server is gone. Clean them up so no stale token stays behind; absent ones are ignored.
    if (r.ok) for (const key of [`mcp:${n}:${GATEWAY_SECRET}`, `mcp:${n}:${GATEWAY_SECRET}:endpoint`]) await this.sbx.run(['secret', 'rm', key, '--force'])
    return r
  }

  mcpLoad(name: unknown, sandbox: unknown, load: boolean): Promise<CmdResult> {
    return this.sbx.run(['mcp', load ? 'load' : 'unload', simpleName(name), '--sandbox', v.sandboxName(sandbox)])
  }
}
