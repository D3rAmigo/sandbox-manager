// Linux desktop sandboxes: Xfce in a VNC server inside the sandbox, shown through noVNC.
// The VNC server listens only inside the sandbox; noVNC's port is published to 127.0.0.1 only,
// and every opening sets a new random VNC password. The desktop software comes from a template
// that is built once: a throwaway sandbox installs it from Debian (network allowed for that
// sandbox only), is saved with `sbx template save` and removed again.

import { randomBytes, randomInt } from 'node:crypto'
import { createServer } from 'node:net'
import { DESKTOP_PORT, desktopPort } from '@shared/desktop'
import type { CmdResult, DesktopProgress } from '@shared/types'
import { mt } from './i18n'
import type { SbxService } from './sbx'
import * as v from './validate'

export const DESKTOP_TEMPLATE = 'sbxm-desktop:3'
const START_SCRIPT = '/usr/local/bin/sbxm-desktop'
const MIRROR = 'deb.debian.org'
/** The desktop's screen size; noVNC scales it to the window. */
const SCREEN = '1600x900'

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
  'fonts-noto-core',
  'procps',
  // A browser, a calm look and a wallpaper that works as SVG.
  'firefox-esr',
  // A plain text editor.
  'mousepad',
  'arc-theme',
  'papirus-icon-theme',
  'librsvg2-common'
]

/**
 * Started on every opening, as the sandbox user. Reads the new VNC password and the path of the
 * shared workspace folder (a line that may be empty) from stdin, starts whatever is not running yet
 * and returns at once (the programs keep running detached). TigerVNC reads the password file at each
 * connection, so a running desktop gets the new one too. The app writes this file again on every
 * opening, so desktops from an older template get the current version as well.
 */
export const START_SCRIPT_TEXT = `#!/bin/bash
set -e
umask 077
mkdir -p "$HOME/.vnc"
IFS= read -r pw
IFS= read -r ws || ws=
printf '%s\\n' "$pw" | vncpasswd -f > "$HOME/.vnc/passwd"
# The shared folder as a sidebar bookmark and an icon on the desktop. Paths only ever arrive on stdin.
if [ -n "$ws" ] && [ -d "$ws" ]; then
  mkdir -p "$HOME/Desktop" "$HOME/.config/gtk-3.0"
  ln -sfn -- "$ws" "$HOME/Desktop/$(basename -- "$ws")"
  uri=$(printf '%s' "$ws" | python3 -c 'import sys,urllib.parse;print("file://"+urllib.parse.quote(sys.stdin.read(),safe="/"))' 2>/dev/null) || uri=
  if [ -n "$uri" ]; then
    bm="$HOME/.config/gtk-3.0/bookmarks"
    { grep -v ' Workspace$' "$bm" 2>/dev/null || true; printf '%s Workspace\\n' "$uri"; } > "$bm.new" && mv "$bm.new" "$bm"
  fi
else
  ws=
fi
if ! pgrep -x Xvnc >/dev/null; then
  setsid nohup Xvnc :1 -geometry ${SCREEN} -depth 24 -localhost yes -rfbport 5901 \\
    -SecurityTypes VncAuth -PasswordFile "$HOME/.vnc/passwd" >/tmp/sbxm-xvnc.log 2>&1 </dev/null &
  sleep 1
fi
# Without vncconfig the VNC server does not pass the clipboard on, so copy and paste would not work.
if ! pgrep -x vncconfig >/dev/null; then
  DISPLAY=:1 setsid nohup vncconfig -nowin >/tmp/sbxm-vncconfig.log 2>&1 </dev/null &
fi
if ! pgrep -x xfce4-session >/dev/null; then
  # Programs started from the panel open in the workspace folder.
  [ -n "$ws" ] && cd -- "$ws"
  DISPLAY=:1 setsid nohup dbus-launch --exit-with-session startxfce4 >/tmp/sbxm-xfce.log 2>&1 </dev/null &
fi
if ! pgrep -f "websockify.*${DESKTOP_PORT}" >/dev/null; then
  setsid nohup websockify --web /usr/share/novnc ${DESKTOP_PORT} localhost:5901 >/tmp/sbxm-novnc.log 2>&1 </dev/null &
fi
`

/** A dark blue wallpaper with the words "Linux Sandbox", so you see where you are. */
export const WALLPAPER = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b2a41"/><stop offset="1" stop-color="#324a5f"/></linearGradient></defs><rect width="1920" height="1080" fill="url(#g)"/><circle cx="1500" cy="260" r="420" fill="#ffffff" fill-opacity="0.03"/><circle cx="380" cy="900" r="520" fill="#ffffff" fill-opacity="0.03"/><text x="960" y="570" text-anchor="middle" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="104" font-weight="600" letter-spacing="8" fill="#ffffff" fill-opacity="0.18">Linux Sandbox</text></svg>`

const xfconf = (channel: string, body: string) => `<?xml version="1.0" encoding="UTF-8"?>\n<channel name="${channel}" version="1.0">\n${body}\n</channel>`

const monitor = (name: string) =>
  `<property name="${name}" type="empty"><property name="workspace0" type="empty"><property name="color-style" type="int" value="0"/><property name="image-style" type="int" value="5"/><property name="last-image" type="string" value="/usr/share/backgrounds/sbxm.svg"/></property></property>`

/** Defaults for every user of the template: dark theme, icons, fonts, wallpaper and the browser as default. */
const XFCONF_DIR = '/etc/xdg/xfce4/xfconf/xfce-perchannel-xml'
const FIREFOX_POLICIES = JSON.stringify({
  policies: {
    OverrideFirstRunPage: '',
    OverridePostUpdatePage: '',
    DisableTelemetry: true,
    DisableFirefoxStudies: true,
    NoDefaultBookmarks: true,
    DontCheckDefaultBrowser: true,
    Homepage: { URL: 'about:blank', StartPage: 'homepage' }
  }
})

const LOOK_FILES: [string, string][] = [
  ['/usr/share/backgrounds/sbxm.svg', WALLPAPER],
  [
    `${XFCONF_DIR}/xfce4-desktop.xml`,
    xfconf(
      'xfce4-desktop',
      `<property name="backdrop" type="empty"><property name="screen0" type="empty">${monitor('monitorVNC-0')}${monitor('monitor0')}</property></property>`
    )
  ],
  [
    `${XFCONF_DIR}/xsettings.xml`,
    xfconf(
      'xsettings',
      '<property name="Net" type="empty"><property name="ThemeName" type="string" value="Arc-Dark"/><property name="IconThemeName" type="string" value="Papirus-Dark"/></property>' +
        '<property name="Gtk" type="empty"><property name="FontName" type="string" value="Noto Sans 10"/><property name="MonospaceFontName" type="string" value="DejaVu Sans Mono 10"/></property>' +
        '<property name="Xft" type="empty"><property name="Antialias" type="int" value="1"/><property name="HintStyle" type="string" value="hintslight"/><property name="RGBA" type="string" value="rgb"/></property>'
    )
  ],
  [
    `${XFCONF_DIR}/xfwm4.xml`,
    xfconf(
      'xfwm4',
      '<property name="general" type="empty"><property name="theme" type="string" value="Arc-Dark"/><property name="title_font" type="string" value="Noto Sans Bold 10"/><property name="use_compositing" type="bool" value="false"/></property>'
    )
  ],
  ['/etc/xdg/mimeapps.list', '[Default Applications]\ntext/plain=org.xfce.mousepad.desktop;\n'],
  ['/etc/xdg/xfce4/helpers.rc', 'WebBrowser=firefox\nFileManager=Thunar\nTerminalEmulator=xfce4-terminal\n'],
  // No welcome pages, no telemetry, an empty start page.
  ['/usr/lib/firefox-esr/distribution/policies.json', FIREFOX_POLICIES]
]

const LOOK_SCRIPT = [
  `sudo mkdir -p /usr/share/backgrounds /usr/lib/firefox-esr/distribution ${XFCONF_DIR}`,
  ...LOOK_FILES.map(([path, text], i) => `sudo tee ${path} >/dev/null <<'SBXM_EOF_${i}'\n${text}\nSBXM_EOF_${i}`),
  // The dock's browser button shows Firefox itself, not the generic "web browser" entry.
  'sudo sed -i s/xfce4-web-browser.desktop/firefox-esr.desktop/ /etc/xdg/xfce4/panel/default.xml'
].join('\n')

const INSTALL_SCRIPT = [
  'set -e',
  'sudo apt-get update -q',
  `sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -q --no-install-recommends ${PACKAGES.join(' ')}`,
  'sudo apt-get clean',
  'sudo rm -rf /var/lib/apt/lists/*',
  LOOK_SCRIPT
].join('\n')

/** noVNC's page with everything in the fragment, so the password never travels in a request. */
export function desktopUrl(port: number, password: string): string {
  if (!Number.isInteger(port) || port <= 0 || port >= 65536) throw new Error('port')
  if (!/^[A-Za-z0-9]{8}$/.test(password)) throw new Error('password')
  return `http://127.0.0.1:${port}/vnc.html#autoconnect=1&resize=scale&reconnect=1&password=${password}`
}

/**
 * Loads noVNC's page into a desktop window. In a window that already shows it only the fragment
 * (the new password) differs, which would not load the page again, so it is cleared first.
 * Closing the window or opening it again while it loads is no error. Electron's own message is
 * not passed on: it contains the URL and with it the password.
 */
export async function loadDesktopPage(w: { loadURL(url: string): Promise<void>; isDestroyed(): boolean }, url: string, reused: boolean): Promise<void> {
  try {
    if (reused) await w.loadURL('about:blank')
    await w.loadURL(url)
  } catch (e) {
    const code = (e as { code?: string }).code
    if (w.isDestroyed() || code === 'ERR_ABORTED') return
    throw new Error(code ?? 'load failed')
  }
}

/** VNC passwords count only their first 8 characters. */
export function newPassword(): string {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
  return Array.from({ length: 8 }, () => abc[randomInt(abc.length)]).join('')
}

/** The workspace path as it goes to the start script: absolute, one line, or nothing. */
export function safeDir(dir: string | null | undefined): string {
  if (typeof dir !== 'string' || !dir.startsWith('/') || dir.length >= 4096) return ''
  for (let i = 0; i < dir.length; i++) {
    const c = dir.charCodeAt(i)
    if (c < 32 || c === 127) return ''
  }
  return dir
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
  async start(
    nameIn: string,
    workdir?: string | null,
    onProgress?: (p: DesktopProgress) => void
  ): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
    const name = v.sandboxName(nameIn)
    const report = (phase: DesktopProgress['phase'], percent: number, to = percent) => onProgress?.({ name, phase, percent, to })
    const failed = (error: string) => {
      report('failed', 0)
      return { ok: false as const, error }
    }
    report('sandbox', 3, 40)
    let sb = (await this.sbx.list(true)).sandboxes.find((s) => s.name === name)
    if (!sb) return failed(mt('pty.noSandbox', { name }))
    // Always detached (`sbx run -d`, also when it runs): otherwise sbx stops the sandbox 30 s
    // after the last session ends, and starting the desktop is such a session.
    const started = await this.sbx.start(name)
    if (!started.ok) return failed(started.stderr || started.error || mt('sbx.unknownError'))
    if (sb.status !== 'running') sb = (await this.sbx.list(true)).sandboxes.find((s) => s.name === name) ?? sb
    const port = desktopPort(sb.ports)
    if (!port) return failed(mt('desktop.noPort'))
    report('setup', 45, 70)
    const password = newPassword()
    // The current script goes in on every opening (older templates have an older one). Without sudo or
    // with no desktop at all, the start below says so.
    await this.sbx.run(['exec', '-i', name, 'sudo', 'tee', START_SCRIPT], { timeoutMs: 60_000, input: START_SCRIPT_TEXT })
    const r = await this.sbx.run(['exec', '-i', name, START_SCRIPT], { timeoutMs: 60_000, input: `${password}\n${safeDir(workdir)}\n` })
    if (!r.ok) return failed(r.code === 127 || r.code === 126 ? mt('desktop.notDesktop') : r.stderr || r.error || mt('sbx.unknownError'))
    const url = desktopUrl(port, password)
    // websockify needs a moment before it answers.
    for (let i = 0; i < 30; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/vnc.html`, { signal: AbortSignal.timeout(2000) })
        if (res.ok) {
          report('done', 100)
          return { ok: true, url }
        }
      } catch {
        // not up yet
      }
      // The last step: from 70 % towards 98 % while websockify comes up.
      report('wait', 70 + Math.round((i / 30) * 28), 98)
      await new Promise((s) => setTimeout(s, 500))
    }
    return failed(mt('desktop.noAnswer'))
  }
}
