// Desktop sandboxes: what gets published, which commands run, and that the build sandbox and its
// network rule never outlive the build.
import type { CmdResult, Sandbox } from '@shared/types'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DESKTOP_PORT, desktopPort } from '../src/shared/desktop'

vi.mock('@lydell/node-pty', () => ({ spawn: vi.fn() }))
vi.mock('electron', () => ({ app: { isPackaged: true, commandLine: { hasSwitch: () => false } } }))
const { Desktop, DESKTOP_TEMPLATE, START_SCRIPT_TEXT, WALLPAPER, desktopUrl, freePort, loadDesktopPage, newPassword, safeDir } = await import(
  '../src/main/desktop'
)
const { SbxService } = await import('../src/main/sbx')
const { mt } = await import('../src/main/i18n')

const ok = (stdout = ''): CmdResult => ({ ok: true, code: 0, stdout, stderr: '' })
const bad = (stderr: string, code: number | null = 1): CmdResult => ({ ok: false, code, stdout: '', stderr })

describe('desktopPort', () => {
  it('takes noVNC published on this computer only', () => {
    expect(desktopPort([{ host_ip: '127.0.0.1', host_port: 51234, sandbox_port: DESKTOP_PORT }])).toBe(51234)
    expect(desktopPort([{ host_ip: '0.0.0.0', host_port: 51234, sandbox_port: DESKTOP_PORT }])).toBeNull()
    expect(desktopPort([{ host_ip: '127.0.0.1', host_port: 51234, sandbox_port: 8080 }])).toBeNull()
    expect(desktopPort([{ host_ip: '127.0.0.1', host_port: 51234, sandbox_port: DESKTOP_PORT, inactive: true }])).toBeNull()
    expect(desktopPort([{ host_ip: '127.0.0.1', sandbox_port: DESKTOP_PORT }])).toBeNull()
    expect(desktopPort(undefined)).toBeNull()
  })
})

describe('desktopUrl and passwords', () => {
  it('keeps the password in the fragment, which is never sent', () => {
    const url = new URL(desktopUrl(51234, 'Ab3dEf7h'))
    expect(url.origin).toBe('http://127.0.0.1:51234')
    expect(url.pathname).toBe('/vnc.html')
    expect(url.search).toBe('')
    expect(url.hash).toContain('password=Ab3dEf7h')
  })

  it('refuses odd ports and passwords', () => {
    expect(() => desktopUrl(0, 'Ab3dEf7h')).toThrow()
    expect(() => desktopUrl(70000, 'Ab3dEf7h')).toThrow()
    expect(() => desktopUrl(51234, 'a&b=c#d1')).toThrow()
    expect(() => desktopUrl(51234, 'short')).toThrow()
  })

  it('makes 8 character passwords that differ', () => {
    const a = newPassword()
    expect(a).toMatch(/^[A-Za-z0-9]{8}$/)
    expect(new Set(Array.from({ length: 20 }, newPassword)).size).toBeGreaterThan(18)
  })

  it('finds a free port on 127.0.0.1', async () => {
    const p = await freePort()
    expect(p).toBeGreaterThan(0)
    expect(p).toBeLessThan(65536)
  })
})

describe('start script', () => {
  it('keeps VNC inside the sandbox and asks for the password', () => {
    expect(START_SCRIPT_TEXT).toContain('-localhost yes')
    expect(START_SCRIPT_TEXT).toContain('-SecurityTypes VncAuth')
    expect(START_SCRIPT_TEXT).not.toMatch(/SecurityTypes None/)
    expect(START_SCRIPT_TEXT).toContain(`websockify --web /usr/share/novnc ${DESKTOP_PORT} localhost:5901`)
    expect(START_SCRIPT_TEXT.startsWith('#!/bin/bash\n')).toBe(true)
  })

  it('starts vncconfig, so the clipboard reaches the client', () => {
    expect(START_SCRIPT_TEXT).toContain('vncconfig -nowin')
  })

  it('takes the workspace from stdin only and never puts it into a command', () => {
    expect(START_SCRIPT_TEXT).toContain('IFS= read -r ws')
    // Every use of the path is in double quotes.
    expect(START_SCRIPT_TEXT).not.toMatch(/[^"]\$ws/)
    expect(START_SCRIPT_TEXT).not.toMatch(/\$\{ws/)
  })
})

describe('loadDesktopPage', () => {
  const url = 'http://127.0.0.1:51234/vnc.html#password=Ab3dEf7h'
  const fails = (code: string) => Object.assign(new Error(`${code} (-2) loading '${url}'`), { code })
  const windowWith = (loadURL: (u: string) => Promise<void>, destroyed = false) => ({ loadURL: vi.fn(loadURL), isDestroyed: () => destroyed })

  it('clears a reused window first, since a new fragment alone does not load the page again', async () => {
    const fresh = windowWith(async () => {})
    await loadDesktopPage(fresh, url, false)
    expect(fresh.loadURL.mock.calls).toEqual([[url]])
    const reused = windowWith(async () => {})
    await loadDesktopPage(reused, url, true)
    expect(reused.loadURL.mock.calls).toEqual([['about:blank'], [url]])
  })

  it('reports a failed load without the password', async () => {
    const err = await loadDesktopPage(
      windowWith(async () => Promise.reject(fails('ERR_CONNECTION_REFUSED'))),
      url,
      false
    ).catch((e: Error) => e)
    expect((err as Error).message).toBe('ERR_CONNECTION_REFUSED')
  })

  it('treats closing or reopening the window while it loads as no error', async () => {
    await expect(
      loadDesktopPage(
        windowWith(async () => Promise.reject(fails('ERR_FAILED')), true),
        url,
        false
      )
    ).resolves.toBeUndefined()
    await expect(
      loadDesktopPage(
        windowWith(async () => Promise.reject(fails('ERR_ABORTED'))),
        url,
        true
      )
    ).resolves.toBeUndefined()
  })
})

describe('safeDir', () => {
  it('lets absolute one-line paths through and drops everything else', () => {
    expect(safeDir('/c/Users/demo/My Project')).toBe('/c/Users/demo/My Project')
    expect(safeDir("/c/it's $HOME")).toBe("/c/it's $HOME")
    expect(safeDir('relative/dir')).toBe('')
    expect(safeDir('/a\nb')).toBe('')
    expect(safeDir('/a\rb')).toBe('')
    expect(safeDir('/a\u0000b')).toBe('')
    expect(safeDir(`/${'x'.repeat(5000)}`)).toBe('')
    expect(safeDir(null)).toBe('')
    expect(safeDir(undefined)).toBe('')
  })
})

describe('desktop look', () => {
  it('shows where you are on the wallpaper', () => {
    expect(WALLPAPER).toContain('>Linux Sandbox</text>')
  })
})

function fakeSbx(answer: (args: string[]) => CmdResult, sandboxes: Partial<Sandbox>[] = []) {
  const calls: { args: string[]; input?: string }[] = []
  const sbx = {
    run: vi.fn(async (args: string[], opts: { input?: string } = {}) => {
      calls.push({ args, input: opts.input })
      return answer(args)
    }),
    templates: vi.fn(async () => [] as string[]),
    list: vi.fn(async () => ({ health: { kind: 'ok' }, sandboxes })),
    start: vi.fn(async (name: string) => {
      calls.push({ args: ['run', '--name', name, '-d'] })
      return ok()
    })
  }
  // biome-ignore lint/suspicious/noExplicitAny: a stand-in with only what Desktop uses.
  return { sbx: sbx as any, calls }
}

describe('Desktop.buildTemplate', () => {
  it('builds in a throwaway sandbox, allows Debian for it only and removes it', async () => {
    const { sbx, calls } = fakeSbx(() => ok())
    const r = await new Desktop(sbx).buildTemplate()
    expect(r.ok).toBe(true)
    const name = calls[0].args[2]
    expect(name).toMatch(/^sbxm-desktop-build-[0-9a-f]{6}$/)
    expect(calls.map((c) => c.args[0])).toEqual(['create', 'policy', 'exec', 'exec', 'exec', 'stop', 'template', 'rm'])
    expect(calls[1].args).toEqual(['policy', 'allow', 'network', '--sandbox', name, 'deb.debian.org'])
    expect(calls[3].input).toBe(START_SCRIPT_TEXT)
    expect(calls[5].args).toEqual(['stop', name])
    expect(calls[6].args).toEqual(['template', 'save', name, DESKTOP_TEMPLATE])
    expect(calls[7].args).toEqual(['rm', name, '--force'])
    // Never a global rule, never a workspace.
    for (const c of calls) if (c.args[0] === 'policy') expect(c.args).toContain('--sandbox')
    expect(calls[0].args).toEqual(['create', '--name', name, '--no-progress', 'shell'])
  })

  it('removes the build sandbox when a step fails and stops there', async () => {
    const { sbx, calls } = fakeSbx((a) => (a[0] === 'exec' ? bad('apt failed') : ok()))
    const r = await new Desktop(sbx).buildTemplate()
    expect(r.ok).toBe(false)
    expect(r.stderr).toBe('apt failed')
    expect(calls.map((c) => c.args[0])).toEqual(['create', 'policy', 'exec', 'rm'])
  })
})

describe('Desktop.start', () => {
  afterEach(() => vi.unstubAllGlobals())
  const desk: Partial<Sandbox> = { name: 'desk', status: 'running', ports: [{ host_ip: '127.0.0.1', host_port: 51234, sandbox_port: DESKTOP_PORT }] }

  it('starts the desktop with a new password on stdin and waits for noVNC', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true }))
    )
    const { sbx, calls } = fakeSbx(() => ok(), [desk])
    const r = await new Desktop(sbx).start('desk')
    expect(r.ok).toBe(true)
    // The current start script is written first, then run.
    const execs = calls.filter((c) => c.args[0] === 'exec')
    expect(execs[0].args).toEqual(['exec', '-i', 'desk', 'sudo', 'tee', '/usr/local/bin/sbxm-desktop'])
    expect(execs[0].input).toBe(START_SCRIPT_TEXT)
    const exec = execs[1]
    expect(exec?.args).toEqual(['exec', '-i', 'desk', '/usr/local/bin/sbxm-desktop'])
    const [pw, dir] = (exec?.input ?? '').split('\n')
    expect(pw).toMatch(/^[A-Za-z0-9]{8}$/)
    expect(dir).toBe('')
    expect(r.ok && r.url).toBe(desktopUrl(51234, pw))
    // The password goes on stdin, never into the arguments.
    expect(exec?.args.join(' ')).not.toContain(pw)
  })

  it('reports progress step by step, from the sandbox start to done, and never goes backwards', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true }))
    )
    const { sbx } = fakeSbx(() => ok(), [desk])
    const seen: { phase: string; percent: number; to: number }[] = []
    const r = await new Desktop(sbx).start('desk', null, (p) => seen.push(p))
    expect(r.ok).toBe(true)
    expect(seen.map((p) => p.phase)).toEqual(['sandbox', 'setup', 'done'])
    expect(seen.map((p) => p.percent)).toEqual([...seen.map((p) => p.percent)].sort((a, b) => a - b))
    expect(seen.at(-1)).toMatchObject({ phase: 'done', percent: 100 })
  })

  it('reports a failure so the bar goes away', async () => {
    const { sbx } = fakeSbx(() => bad('not found', 127), [desk])
    const seen: string[] = []
    await new Desktop(sbx).start('desk', null, (p) => seen.push(p.phase))
    expect(seen.at(-1)).toBe('failed')
  })

  it('hands the workspace folder to the script on stdin, never in the arguments', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true }))
    )
    const { sbx, calls } = fakeSbx(() => ok(), [desk])
    await new Desktop(sbx).start('desk', "/c/Users/demo/it's $HOME/project")
    const exec = calls.filter((c) => c.args[0] === 'exec')[1]
    expect(exec.input?.split('\n')[1]).toBe("/c/Users/demo/it's $HOME/project")
    expect(exec.args.join(' ')).not.toContain('demo')
    // A path with a line break would be two lines for the script: dropped.
    const again = fakeSbx(() => ok(), [desk])
    await new Desktop(again.sbx).start('desk', '/a\nb')
    expect(again.calls.filter((c) => c.args[0] === 'exec')[1].input?.split('\n')[1]).toBe('')
  })

  it('always puts the sandbox in detached mode first, so sbx does not stop it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true }))
    )
    for (const status of ['stopped', 'running']) {
      const { sbx, calls } = fakeSbx(() => ok(), [{ ...desk, status }])
      await new Desktop(sbx).start('desk')
      expect(calls[0].args).toEqual(['run', '--name', 'desk', '-d'])
      expect(calls[1].args[0]).toBe('exec')
    }
  })

  it('says so when the sandbox has no desktop', async () => {
    const { sbx } = fakeSbx(() => bad('not found', 127), [desk])
    const r = await new Desktop(sbx).start('desk')
    expect(r).toEqual({ ok: false, error: mt('desktop.notDesktop') })
    const { sbx: s2 } = fakeSbx(() => ok(), [{ ...desk, ports: [] }])
    expect(await new Desktop(s2).start('desk')).toEqual({ ok: false, error: mt('desktop.noPort') })
  })
})

describe('SbxService.create with desktop', () => {
  it('uses the shell agent, the template and a port on 127.0.0.1', async () => {
    const s = new SbxService()
    vi.spyOn(s, 'agents').mockResolvedValue(['claude', 'shell'])
    const run = vi.spyOn(s, 'run').mockResolvedValue(ok())
    await s.create({ name: 'desk', agent: 'claude', extraWorkspaces: [], ports: ['8080:80'], template: 'other:1', desktop: true })
    const args = run.mock.calls[0][0]
    expect(args.slice(0, 2)).toEqual(['create', '--name'])
    expect(args).toContain('shell')
    expect(args).not.toContain('claude')
    expect(args[args.indexOf('--template') + 1]).toBe(DESKTOP_TEMPLATE)
    const published = args.filter((_, i) => args[i - 1] === '--publish')
    expect(published[0]).toBe('8080:80')
    expect(published[1]).toMatch(new RegExp(`^127\\.0\\.0\\.1:\\d+:${DESKTOP_PORT}$`))
  })
})
