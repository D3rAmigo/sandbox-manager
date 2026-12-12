// Interactive terminals: sbx run / sbx exec inside a ConPTY via node-pty.
// Each tab is one sbx client process; closing a tab kills only that client.

import { homedir } from 'node:os'
import { type IPty, spawn } from '@lydell/node-pty'
import type { TerminalInfo, TerminalRequest } from '@shared/types'
import { mt } from './i18n'
import { resolveWinget, type SbxService } from './sbx'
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
    if (req.kind === 'install-sbx') {
      const winget = resolveWinget()
      if (!winget) throw new Error(mt('pty.noWinget'))
      // Interactive on purpose: winget asks in the tab before accepting Docker's license.
      return { file: winget, args: ['install', '--id', 'Docker.sbx', '--exact', '--source', 'winget'], title: mt('pty.install'), global: true }
    }
    if (req.kind === 'update-sbx') {
      const winget = resolveWinget()
      if (!winget) throw new Error(mt('pty.noWinget'))
      // Interactive like the installation: winget shows what it does and asks before agreements.
      return { file: winget, args: ['upgrade', '--id', 'Docker.sbx', '--exact', '--source', 'winget'], title: mt('pty.update'), global: true }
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
      env: { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor' } as Record<string, string>,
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

function clamp(n: unknown, min: number, max: number, def: number): number {
  const x = Number(n)
  if (!Number.isFinite(x)) return def
  return Math.max(min, Math.min(max, Math.floor(x)))
}
