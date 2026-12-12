import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { extname, join, resolve, sep } from 'node:path'
import { hostOf, type Lang, resolveLang, setHost } from '@shared/i18n'
import { externalUrlAllowed } from '@shared/security'
import type { AppInfo } from '@shared/types'
import { app, BrowserWindow, dialog, type IpcMainInvokeEvent, ipcMain, Menu, protocol, session, shell } from 'electron'
import { appUpdateCheck, installAppUpdate, latestSbxRelease } from './appUpdate'
import { setMainLang } from './i18n'
import { PtyManager } from './pty'
import { allowTestHooks, SbxService } from './sbx'
import { ValidationError } from './validate'

export const APP_ID = 'dev.sandboxmanager.app'

// Test switches exist only while developing; set before anything resolves the sbx path.
allowTestHooks(!app.isPackaged)

// The installed app refuses remote debugging: it would let any local program drive the
// window and, through it, run sbx commands and type into sandbox terminals.
if (app.isPackaged && (app.commandLine.hasSwitch('remote-debugging-port') || app.commandLine.hasSwitch('remote-debugging-pipe'))) {
  app.exit(1)
}

// The UI is served from app://ui/ instead of file://: file pages get extra rights (reading other
// files, service workers) that this origin does not have, so that fuse can stay off.
const APP_ORIGIN = 'app://ui'
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true } }])

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.json': 'application/json'
}

/** Serves the built UI read-only from out/renderer; nothing outside that folder can be requested. */
function serveUi(): void {
  const root = resolve(join(__dirname, '../renderer'))
  protocol.handle('app', async (req) => {
    const url = new URL(req.url)
    if (req.method !== 'GET' || url.host !== 'ui') return new Response(null, { status: 404 })
    const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)
    const file = resolve(root, `.${rel}`)
    const type = MIME[extname(file).toLowerCase()]
    if (!file.startsWith(root + sep) || !type) return new Response(null, { status: 404 })
    try {
      return new Response(await readFile(file), { headers: { 'content-type': type, 'x-content-type-options': 'nosniff' } })
    } catch {
      return new Response(null, { status: 404 })
    }
  })
}

setHost(hostOf(process.platform))
const isMac = process.platform === 'darwin'
const sbx = new SbxService()
let win: BrowserWindow | null = null
let ptys: PtyManager

const THEME = {
  dark: { color: '#1c1c1f', symbolColor: '#e6e6e6' },
  light: { color: '#f3f3f3', symbolColor: '#1b1b1b' }
}

function send(channel: string, ...args: unknown[]): void {
  if (win && !win.isDestroyed()) win.webContents.send(channel, ...args)
}

function createWindow(): void {
  win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 980,
    minHeight: 600,
    show: false,
    title: 'Sandbox Manager',
    backgroundColor: THEME.dark.color,
    // Own title bar: Windows and Linux draw their window buttons over its right end,
    // macOS keeps its traffic lights at the left, centred in the 40 px bar.
    titleBarStyle: 'hidden',
    ...(isMac ? { trafficLightPosition: { x: 14, y: 13 } } : { titleBarOverlay: { ...THEME.dark, height: 40 } }),
    icon: join(__dirname, '../../build/icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      webviewTag: false,
      devTools: !app.isPackaged,
      spellcheck: false
    }
  })
  win.once('ready-to-show', () => win?.show())

  // New windows and navigation are handled for every web contents in hardenWebContents().

  if (process.env.ELECTRON_RENDERER_URL) void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else void win.loadURL(`${APP_ORIGIN}/index.html`)

  win.on('closed', () => {
    win = null
  })
}

/**
 * Applies to every web contents the app ever creates: no webviews, no new windows, no navigation
 * away from the app. Links go to the default browser after the check above.
 */
function hardenWebContents(): void {
  app.on('web-contents-created', (_e, contents) => {
    contents.on('will-attach-webview', (ev) => ev.preventDefault())
    contents.setWindowOpenHandler(({ url }) => {
      if (externalUrlAllowed(url)) void shell.openExternal(url)
      return { action: 'deny' }
    })
    const stay = (ev: Electron.Event, url: string) => {
      if (url !== contents.getURL()) ev.preventDefault()
    }
    contents.on('will-navigate', stay)
    contents.on('will-redirect', stay)
  })
}

/** The UI needs no camera, microphone, location, notifications or devices; only the clipboard for the terminals. */
function restrictPermissions(): void {
  const allowed = new Set(['clipboard-read', 'clipboard-sanitized-write'])
  const ours = (wc: Electron.WebContents | null) => !!win && wc === win.webContents
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(ours(wc) && allowed.has(permission)))
  session.defaultSession.setPermissionCheckHandler((wc, permission) => ours(wc) && allowed.has(permission))
  session.defaultSession.setDevicePermissionHandler(() => false)
}

/** Registers a handler that turns validation errors into a normal failed result. */
// biome-ignore lint/suspicious/noExplicitAny: IPC arguments arrive untyped; every handler validates them itself.
function handle(channel: string, fn: (...args: any[]) => unknown): void {
  ipcMain.handle(channel, async (e: IpcMainInvokeEvent, ...args: unknown[]) => {
    if (!win || e.sender !== win.webContents) throw new Error('unknown sender')
    try {
      return await fn(...args)
    } catch (err) {
      const msg = err instanceof ValidationError ? err.message : err instanceof Error ? err.message : String(err)
      return { ok: false, code: null, stdout: '', stderr: msg, error: msg }
    }
  })
}

function registerIpc(): void {
  ptys = new PtyManager(sbx, send)
  sbx.onActivity((e) => send('activity:entry', e))

  handle('sbx:list', (bg?: boolean) => sbx.list(!!bg))
  handle('sbx:inspect', (n: string) => sbx.inspect(n))
  handle('sbx:start', (n: string) => sbx.start(n))
  handle('sbx:stop', (n: string) => sbx.stop(n))
  handle('sbx:remove', (n: string) => sbx.remove(n))
  handle('sbx:create', (o) => sbx.create(o))
  handle('sbx:recreatePlan', (n: string) => sbx.recreatePlan(n))
  handle('sbx:recreate', (n: string, plan) => sbx.recreate(n, plan))
  handle('sbx:diagnose', () => sbx.diagnose())
  handle('sbx:daemonStart', () => sbx.daemonStart())
  handle('sbx:setupCheck', () => sbx.setupCheck())
  handle('sbx:updateCheck', () => sbx.updateCheck(latestSbxRelease))
  handle('app:updateCheck', () => appUpdateCheck(!app.isPackaged && process.env.SBXM_TEST_HOOKS === '1'))
  handle('app:updateInstall', () =>
    installAppUpdate(
      !app.isPackaged && process.env.SBXM_TEST_HOOKS === '1',
      (p) => send('app:updateProgress', p),
      () => ptys?.closeAll()
    )
  )
  handle('policy:init', (mode: unknown) => sbx.policyInit(mode))
  handle('sbx:agents', () => sbx.agents())
  handle('sbx:templates', () => sbx.templates())
  handle('secret:list', () => sbx.secretList())
  handle('secret:services', () => sbx.secretServices())
  handle('secret:set', (svc: string, value: string, s?: string, replace?: boolean) => sbx.secretSet(svc, value, s || undefined, !!replace))
  handle('secret:remove', (svc: string, s?: string) => sbx.secretRemove(svc, s || undefined))

  handle('policy:list', (s?: string) => sbx.policyList(s || undefined))
  handle('policy:add', (d, r, s?: string) => sbx.policyAdd(d, r, s || undefined))
  handle('policy:remove', (id: string, s?: string) => sbx.policyRemove(id, s || undefined))
  handle('policy:log', (s?: string) => sbx.policyLog(s || undefined))
  handle('policy:approvals', () => sbx.approvals())
  handle('policy:approvalRespond', (id: string, opt: string) => sbx.approvalRespond(id, opt))

  handle('port:list', (n: string) => sbx.portList(n))
  handle('port:publish', (n: string, spec: string) => sbx.portPublish(n, spec))
  handle('port:unpublish', (n: string, spec: string) => sbx.portUnpublish(n, spec))

  handle('activity:list', () => sbx.activity())
  handle('activity:clear', () => sbx.clearActivity())

  handle('dialog:pickFolder', async () => {
    if (!win) return null
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] })
    return r.canceled ? null : (r.filePaths[0] ?? null)
  })

  handle('term:open', async (req) => ({ ok: true, info: await ptys.open(req) }))
  ipcMain.on('term:write', (e, id: unknown, data: unknown) => {
    if (e.sender === win?.webContents && typeof id === 'string' && typeof data === 'string') ptys.write(id, data)
  })
  ipcMain.on('term:resize', (e, id: unknown, cols: unknown, rows: unknown) => {
    if (e.sender === win?.webContents && typeof id === 'string') ptys.resize(id, Number(cols), Number(rows))
  })
  ipcMain.on('term:close', (e, id: unknown) => {
    if (e.sender === win?.webContents && typeof id === 'string') ptys.close(id)
  })
  ipcMain.on('shell:openExternal', (e, url: unknown) => {
    if (e.sender === win?.webContents && typeof url === 'string' && /^https:\/\/[^\s]+$/.test(url) && externalUrlAllowed(url)) void shell.openExternal(url)
  })
  ipcMain.on('lang:set', (e, lang: unknown) => {
    if (e.sender === win?.webContents && (lang === 'de' || lang === 'en')) setMainLang(lang as Lang)
  })
  handle(
    'app:info',
    (): AppInfo => ({
      version: app.getVersion(),
      electron: process.versions.electron,
      sbxPath: sbx.sbxPath,
      noticesAvailable: existsSync(noticesPath()),
      home: homedir(),
      platform: process.platform
    })
  )
  handle('app:openNotices', async () => {
    const p = noticesPath()
    if (existsSync(p)) await shell.openPath(p)
  })
  ipcMain.on('theme:set', (e, theme: unknown) => {
    if (e.sender !== win?.webContents || (theme !== 'dark' && theme !== 'light')) return
    try {
      if (!isMac) win.setTitleBarOverlay({ ...THEME[theme], height: 40 })
      win.setBackgroundColor(THEME[theme].color)
    } catch {
      /* overlay not supported */
    }
  })
}

/** Third-party license notices: shipped next to the app (resources), in the project root while developing. */
function noticesPath(): string {
  return app.isPackaged ? join(process.resourcesPath, 'THIRD_PARTY_NOTICES.txt') : join(app.getAppPath(), 'THIRD_PARTY_NOTICES.txt')
}

// One window per user: a second start brings the running one to the front and exits.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.focus()
  })

  hardenWebContents()

  app.whenReady().then(() => {
    app.setAppUserModelId(APP_ID)
    // No application menu in the installed app: it only offers reload and developer tools.
    // macOS needs one for Quit, Hide and the edit shortcuts (copy and paste in text fields).
    if (isMac) Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]))
    else if (app.isPackaged) Menu.setApplicationMenu(null)
    restrictPermissions()
    serveUi()
    setMainLang(resolveLang(app.getLocale()))
    registerIpc()
    createWindow()
  })

  app.on('window-all-closed', () => {
    ptys?.closeAll()
    app.quit()
  })
}
