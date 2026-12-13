// Linux desktop sandboxes: Xfce in a VNC server inside the sandbox, shown through noVNC.
// The VNC server listens only inside the sandbox; noVNC's port is published to 127.0.0.1 only,
// and every opening sets a new random VNC password. The desktop software comes from a template
// that is built once: a throwaway sandbox installs it from Debian (network allowed for that
// sandbox only), is saved with `sbx template save` and removed again.

import { randomBytes, randomInt } from 'node:crypto'
import { createServer } from 'node:net'
import { DESKTOP_PORT, desktopPort } from '@shared/desktop'
import type { CmdResult } from '@shared/types'
import { mt } from './i18n'
import type { SbxService } from './sbx'
import * as v from './validate'

export const DESKTOP_TEMPLATE = 'sbxm-desktop:1'
const START_SCRIPT = '/usr/local/bin/sbxm-desktop'
const MIRROR = 'deb.debian.org'

const PACKAGES = [
  'xfce4',
  'xfce4-terminal',
  'dbus-x11',
  'tigervnc-standalone-server',
  'tigervnc-tools',
  'novnc',
  'python3-websockify',
  'xfonts-base',
  'fonts-dejavu-core',
  'procps'
]

/**
 * Started on every opening, as the sandbox user. Reads the new VNC password from stdin, starts
 * whatever is not running yet and returns at once (the programs keep running detached).
 * TigerVNC reads the password file at each connection, so a running desktop gets the new one too.
 */
export const START_SCRIPT_TEXT = `#!/bin/bash
set -e
umask 077
mkdir -p "$HOME/.vnc"
IFS= read -r pw
printf '%s\\n' "$pw" | vncpasswd -f > "$HOME/.vnc/passwd"
if ! pgrep -x Xvnc >/dev/null; then
  setsid nohup Xvnc :1 -geometry 1600x900 -depth 24 -localhost yes -rfbport 5901 \\
    -SecurityTypes VncAuth -PasswordFile "$HOME/.vnc/passwd" >/tmp/sbxm-xvnc.log 2>&1 </dev/null &
  sleep 1
fi
if ! pgrep -x xfce4-session >/dev/null; then
  DISPLAY=:1 setsid nohup dbus-launch --exit-with-session startxfce4 >/tmp/sbxm-xfce.log 2>&1 </dev/null &
fi
if ! pgrep -f "websockify.*${DESKTOP_PORT}" >/dev/null; then
  setsid nohup websockify --web /usr/share/novnc ${DESKTOP_PORT} localhost:5901 >/tmp/sbxm-novnc.log 2>&1 </dev/null &
fi
`

const INSTALL_SCRIPT = [
  'set -e',
  'sudo apt-get update -q',
  `sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -q --no-install-recommends ${PACKAGES.join(' ')}`,
  'sudo apt-get clean',
  'sudo rm -rf /var/lib/apt/lists/*'
].join('\n')

/** noVNC's page with everything in the fragment, so the password never travels in a request. */
export function desktopUrl(port: number, password: string): string {
  if (!Number.isInteger(port) || port <= 0 || port >= 65536) throw new Error('port')
  if (!/^[A-Za-z0-9]{8}$/.test(password)) throw new Error('password')
  return `http://127.0.0.1:${port}/vnc.html#autoconnect=1&resize=remote&reconnect=1&password=${password}`
}

/** VNC passwords count only their first 8 characters. */
export function newPassword(): string {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
  return Array.from({ length: 8 }, () => abc[randomInt(abc.length)]).join('')
}

/** A free port on 127.0.0.1, for publishing noVNC. */
export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer()
    s.once('error', reject)
    s.listen(0, '127.0.0.1', () => {
      const a = s.address()
      const port = typeof a === 'object' && a ? a.port : 0
      s.close(() => (port ? resolve(port) : reject(new Error('port'))))
    })
  })
}

const fail = (stderr: string): CmdResult => ({ ok: false, code: null, stdout: '', stderr })

export class Desktop {
  private building = false

  constructor(private sbx: SbxService) {}

  async templateReady(): Promise<boolean> {
    return (await this.sbx.templates()).includes(DESKTOP_TEMPLATE)
  }

  /** Builds the template in a throwaway sandbox, which is removed again whatever happens. */
  async buildTemplate(): Promise<CmdResult> {
    if (this.building) return fail(mt('desktop.building'))
    this.building = true
    const name = `sbxm-desktop-build-${randomBytes(3).toString('hex')}`
    try {
      const steps: [string[], { timeoutMs: number; input?: string }][] = [
        [['create', '--name', name, '--no-progress', 'shell'], { timeoutMs: 15 * 60_000 }],
        [['policy', 'allow', 'network', '--sandbox', name, MIRROR], { timeoutMs: 60_000 }],
        [['exec', name, 'bash', '-c', INSTALL_SCRIPT], { timeoutMs: 30 * 60_000 }],
        [['exec', '-i', name, 'sudo', 'tee', START_SCRIPT], { timeoutMs: 60_000, input: START_SCRIPT_TEXT }],
        [['exec', name, 'sudo', 'chmod', '755', START_SCRIPT], { timeoutMs: 60_000 }],
        // template save asks to stop a running sandbox, which --no-input turns into an error.
        [['stop', name], { timeoutMs: 5 * 60_000 }],
        [['template', 'save', name, DESKTOP_TEMPLATE], { timeoutMs: 30 * 60_000 }]
      ]
      for (const [args, opts] of steps) {
        const r = await this.sbx.run(args, opts)
        if (!r.ok) return r
      }
      return { ok: true, code: 0, stdout: mt('desktop.built'), stderr: '' }
    } finally {
      await this.sbx.run(['rm', name, '--force'], { timeoutMs: 5 * 60_000 })
      this.building = false
    }
  }

  /**
   * Starts the sandbox if needed, then the desktop inside it with a new password.
   * Returns noVNC's address for this opening.
   */
  async start(nameIn: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
    const name = v.sandboxName(nameIn)
    let sb = (await this.sbx.list(true)).sandboxes.find((s) => s.name === name)
    if (!sb) return { ok: false, error: mt('pty.noSandbox', { name }) }
    // Always detached (`sbx run -d`, also when it runs): otherwise sbx stops the sandbox 30 s
    // after the last session ends, and starting the desktop is such a session.
    const started = await this.sbx.start(name)
    if (!started.ok) return { ok: false, error: started.stderr || started.error || mt('sbx.unknownError') }
    if (sb.status !== 'running') sb = (await this.sbx.list(true)).sandboxes.find((s) => s.name === name) ?? sb
    const port = desktopPort(sb.ports)
    if (!port) return { ok: false, error: mt('desktop.noPort') }
    const password = newPassword()
    const r = await this.sbx.run(['exec', '-i', name, START_SCRIPT], { timeoutMs: 60_000, input: `${password}\n` })
    if (!r.ok) return { ok: false, error: r.code === 127 || r.code === 126 ? mt('desktop.notDesktop') : r.stderr || r.error || mt('sbx.unknownError') }
    const url = desktopUrl(port, password)
    // websockify needs a moment before it answers.
    for (let i = 0; i < 30; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/vnc.html`, { signal: AbortSignal.timeout(2000) })
        if (res.ok) return { ok: true, url }
      } catch {
        // not up yet
      }
      await new Promise((s) => setTimeout(s, 500))
    }
    return { ok: false, error: mt('desktop.noAnswer') }
  }
}
