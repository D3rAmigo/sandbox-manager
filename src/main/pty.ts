// Interactive terminals: sbx run / sbx exec in a pseudo terminal via node-pty (ConPTY on Windows).
// Each tab is one sbx client process; closing a tab kills only that client.

import { homedir } from 'node:os'
import { type IPty, spawn } from '@lydell/node-pty'
import type { TerminalInfo, TerminalRequest } from '@shared/types'
import { GATEWAY_SECRET, gatewayUrl, mcpUrl, simpleName } from './extras'
import { enableHypervisorArgs } from './hypervisor'
import { mt } from './i18n'
import { childEnv, HOST, resolveInstaller, resolveSbxPath, type SbxService, updateManager } from './sbx'
import * as v from './validate'

interface Session {
  pty: IPty
  info: TerminalInfo
}

export class PtyManager {
  private sessions = new Map<string, Session>()
  private counter = 0

  constructor(
    private sbx: SbxService,
    private send: (channel: string, ...args: unknown[]) => void
  ) {}

  /** Builds the argv for a tab. file is set when the program is not sbx. */
  static argsFor(req: TerminalRequest): { args: string[]; title: string; file?: string; global?: boolean } {
    if (req.kind === 'login') return { args: ['login'], title: mt('pty.login'), global: true }
    // OpenAI sign-in for Codex: sbx opens the browser on this PC and stores the result as a global secret.
    if (req.kind === 'openai-oauth') return { args: ['secret', 'set', 'openai', '--oauth'], title: mt('pty.openaiOauth'), global: true }
    // Registering a remote MCP server may start an OAuth sign-in in the browser, so it runs visibly.
    // Only --url: --command servers run on the host with the user's full rights.
    if (req.kind === 'mcp-add') {
      const name = simpleName(req.mcpName)
      return { args: ['mcp', 'add', name, '--url', mcpUrl(req.mcpUrl)], title: mt('pty.mcpAdd', { name }), global: true }
    }
    // Local gateway: the token goes into the sbx secret store (typed in the tab, never through this app), the
    // server is registered with a header that only references that secret. Loopback address only.
    if (req.kind === 'mcp-gateway-secret') {
      const name = simpleName(req.mcpName)
      return { args: ['secret', 'set', `mcp:${name}:${GATEWAY_SECRET}`], title: mt('pty.mcpSecret', { name }), global: true }
    }
    if (req.kind === 'mcp-gateway-add') {
      const name = simpleName(req.mcpName)
      return {
        args: ['mcp', 'add', name, '--url', gatewayUrl(req.mcpPort), '--header', `Authorization: Bearer \${${GATEWAY_SECRET}}`, '--skip-ssrf-check'],
        title: mt('pty.mcpAdd', { name }),
        global: true
      }
    }
    // Windows: switch on the hypervisor. The tab shows the UAC step, the elevated window shows the result.
    if (req.kind === 'enable-hypervisor') {
      if (HOST !== 'win') throw new v.ValidationError(mt('v.termKind'))
      return { file: 'powershell.exe', args: enableHypervisorArgs(mt('pty.hvIntro')), title: mt('pty.hv'), global: true }
    }
    if (req.kind === 'install-sbx' || req.kind === 'update-sbx') {
      const cmd = installCommand(
        req.kind === 'install-sbx' ? 'install' : 'update',
        HOST,
        resolveInstaller(),
        req.kind === 'update-sbx' ? updateManager(resolveSbxPath()) : null
      )
      if (!cmd) throw new Error(mt('pty.noWinget'))
      return { ...cmd, title: mt(req.kind === 'install-sbx' ? 'pty.install' : 'pty.update'), global: true }
    }
    const name = v.sandboxName(req.sandbox)
    switch (req.kind) {
      case 'agent':
        return { args: ['run', '--name', name], title: mt('pty.agent', { name }) }
      case 'agent-args':
        return { args: ['run', '--name', name, '--', ...v.agentArgs(req.args)], title: mt('pty.agent', { name }) }
      case 'agent-continue':
        return { args: ['run', '--name', name, '--', '--continue'], title: mt('pty.agentContinue', { name }) }
      case 'shell':
        return { args: ['exec', '-it', name, 'bash'], title: `${name} · bash` }
      case 'shell-root':
        return { args: ['exec', '-it', '-u', 'root', name, 'bash'], title: `${name} · root` }
      case 'custom': {
        const cmd = v.command(req.command)
        return { args: ['exec', '-it', name, 'bash', '-lc', cmd], title: `${name} · ${cmd.length > 24 ? `${cmd.slice(0, 24)}…` : cmd}` }
      }
      default:
        throw new v.ValidationError(mt('v.termKind'))
    }
  }

  async open(req: TerminalRequest): Promise<TerminalInfo> {
    const { args, title, file, global } = PtyManager.argsFor(req)

    if (!global) {
      // Start a stopped sandbox detached first: a sandbox that an attached client
      // started stops again once that client exits, so closing the tab would stop it.
      const status = await this.sbx.statusOf(req.sandbox)
      if (status === null) throw new Error(mt('pty.noSandbox', { name: req.sandbox }))
      if (status !== 'running') {
        const r = await this.sbx.start(req.sandbox)
        if (!r.ok) throw new Error(mt('pty.startFailed', { error: (r.stderr || r.stdout).trim() }))
      }
    }

    const id = `t${++this.counter}`
    const cols = clamp(req.cols, 20, 500, 120)
    const rows = clamp(req.rows, 5, 200, 30)
    const pty = spawn(file ?? this.sbx.sbxPath, args, {
      name: 'xterm-256color',
      cols,
      rows,
      cwd: homedir(),
      env: childEnv({ TERM: 'xterm-256color', COLORTERM: 'truecolor' }),
      useConpty: true
    })
    const info: TerminalInfo = { id, title }
    const started = Date.now()
    const entry = this.sbx.record({
      ts: new Date(started).toISOString(),
      kind: 'terminal',
      args: file ? [file, ...args] : args,
      code: null,
      stdout: '',
      stderr: '',
      durationMs: 0,
      background: false,
      running: true
    })
    this.sessions.set(id, { pty, info })
    pty.onData((d) => this.send('term:data', id, d))
    pty.onExit(({ exitCode }) => {
      this.sessions.delete(id)
      entry.running = false
      entry.code = exitCode
      entry.durationMs = Date.now() - started
      entry.stdout = mt('pty.sessionEnded')
      this.sbx.update(entry)
      this.send('term:exit', id, exitCode)
    })
    return info
  }

  write(id: string, data: string): void {
    if (typeof data === 'string') this.sessions.get(id)?.pty.write(data)
  }

  resize(id: string, cols: number, rows: number): void {
    const s = this.sessions.get(id)
    if (!s) return
    try {
      s.pty.resize(clamp(cols, 20, 500, 120), clamp(rows, 5, 200, 30))
    } catch {
      /* process may have just exited */
    }
  }

  close(id: string): void {
    const s = this.sessions.get(id)
    if (!s) return
    try {
      s.pty.kill()
    } catch {
      /* already gone */
    }
  }

  closeAll(): void {
    for (const id of [...this.sessions.keys()]) this.close(id)
  }
}

/**
 * The documented commands that install or update Docker Sandboxes, run interactively in a tab
 * so the user sees them and answers license or sudo prompts there. Fixed text only: nothing the
 * user typed ends up in the shell line on macOS and Linux.
 * Windows: winget. macOS: Homebrew from Docker's tap. Linux: only updates of the docker-sbx package.
 */
export function installCommand(
  what: 'install' | 'update',
  host: 'win' | 'mac' | 'linux',
  installer: string | null,
  manager: 'brew' | 'apt' | null
): { file: string; args: string[] } | null {
  if (host === 'win') {
    if (!installer) return null
    return { file: installer, args: [what === 'install' ? 'install' : 'upgrade', '--id', 'Docker.sbx', '--exact', '--source', 'winget'] }
  }
  if (host === 'mac') {
    if (!installer || (what === 'update' && manager !== 'brew')) return null
    const brew = shellQuote(installer)
    const line = what === 'install' ? `${brew} trust docker/tap && ${brew} install docker/tap/sbx` : `${brew} upgrade docker/tap/sbx`
    return { file: '/bin/sh', args: ['-c', line] }
  }
  if (what === 'update' && manager === 'apt') {
    return { file: '/bin/sh', args: ['-c', 'sudo apt-get update && sudo apt-get install --only-upgrade docker-sbx'] }
  }
  return null
}

function shellQuote(s: string): string {
  return `'${s.replace(/'/g, "'\\''")}'`
}

function clamp(n: unknown, min: number, max: number, def: number): number {
  const x = Number(n)
  if (!Number.isFinite(x)) return def
  return Math.max(min, Math.min(max, Math.floor(x)))
}
