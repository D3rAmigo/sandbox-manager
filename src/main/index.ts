import { existsSync } from 'node:fs'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { homedir, release } from 'node:os'
import { extname, join, posix, resolve, sep } from 'node:path'
import { HIDDEN_AGENTS, HIDDEN_SERVICES } from '@shared/agents'
import { hostOf, type Lang, resolveLang, setHost } from '@shared/i18n'
import { type Notices, parseNotices } from '@shared/notices'
import { externalUrlAllowed } from '@shared/security'
import type { AppInfo, NotifyRequest } from '@shared/types'
import {
  app,
  BrowserWindow,
  dialog,
  type IpcMainInvokeEvent,
  ipcMain,
  Menu,
  Notification,
  nativeImage,
  nativeTheme,
  protocol,
  session,
  shell,
  systemPreferences
} from 'electron'
import { appUpdateCheck, installAppUpdate, latestSbxRelease } from './appUpdate'
import { Desktop, loadDesktopPage } from './desktop'
import { Extras, sandboxPath } from './extras'
import { mt, setMainLang } from './i18n'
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
sbx.planBackupDir = join(app.getPath('userData'), 'recreate-backups')
let win: BrowserWindow | null = null
let ptys: PtyManager

const THEME = {
  dark: { color: '#1c1c1f', symbolColor: '#e6e6e6' },
  light: { color: '#f3f3f3', symbolColor: '#1b1b1b' }
}

let currentTheme: 'dark' | 'light' = 'dark'
/** True while the Windows 11 look has the system Mica material behind a transparent page. */
let micaOn = false

/** Mica needs Windows 11 22H2 (build 22621) or newer. */
function micaSupported(): boolean {
  return process.platform === 'win32' && Number(release().split('.')[2]) >= 22621
}

/** Window background and the caption buttons follow the theme; with Mica both stay transparent so the material shows. */
function applyChrome(): void {
  if (!win || win.isDestroyed()) return
  const theme = THEME[currentTheme]
  try {
    if (!isMac) win.setTitleBarOverlay({ color: micaOn ? '#00000000' : theme.color, symbolColor: theme.symbolColor, height: 48 })
    win.setBackgroundColor(micaOn ? '#00000000' : theme.color)
  } catch {
    /* overlay not supported */
  }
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
    // macOS keeps its traffic lights at the left, centred in the 48 px bar.
    titleBarStyle: 'hidden',
    ...(isMac ? { trafficLightPosition: { x: 14, y: 17 } } : { titleBarOverlay: { ...THEME.dark, height: 48 } }),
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
      if (contents === win?.webContents && externalUrlAllowed(url)) void shell.openExternal(url)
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

const desktopWindows = new Map<string, BrowserWindow>()

/**
 * A sandbox's desktop in its own window: noVNC from 127.0.0.1 in an in-memory session of its own,
 * without preload, permissions or new windows. Opening it again replaces the page, since every
 * opening sets a new password.
 */
async function openDesktopWindow(name: string, url: string): Promise<void> {
  const u = new URL(url)
  if (u.protocol !== 'http:' || u.hostname !== '127.0.0.1' || u.pathname !== '/vnc.html') throw new Error('desktop url')
  let w = desktopWindows.get(name)
  const reused = !!w && !w.isDestroyed()
  if (!w || w.isDestroyed()) {
    const ses = session.fromPartition(`sbxm-desktop-${name}`)
    ses.setPermissionRequestHandler((_wc, _p, cb) => cb(false))
    ses.setPermissionCheckHandler(() => false)
    ses.setDevicePermissionHandler(() => false)
    w = new BrowserWindow({
      width: 1440,
      height: 900,
      title: mt('desktop.windowTitle', { name }),
      backgroundColor: '#000000',
      autoHideMenuBar: true,
      icon: join(__dirname, '../../build/icon.png'),
      webPreferences: {
        session: ses,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        webviewTag: false,
        devTools: !app.isPackaged,
        spellcheck: false
      }
    })
    w.setMenu(null)
    // noVNC sets its own title; keep the sandbox's name.
    w.on('page-title-updated', (e) => e.preventDefault())
    w.on('closed', () => desktopWindows.delete(name))
    desktopWindows.set(name, w)
  }
  w.show()
  w.focus()
  await loadDesktopPage(w, url, reused)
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
  handle('sbx:createFromPlan', (plan) => sbx.createFromPlan(plan))
  // A sandbox's settings as a file the user keeps, and the way back in.
  handle('plan:export', async (n: string) => {
    const r = await sbx.recreatePlan(n)
    if (!r.ok || !r.plan) return { ok: false, error: r.error }
    if (!win) return { ok: false, canceled: true }
    const pick = await dialog.showSaveDialog(win, {
      title: mt('plan.exportTitle'),
      defaultPath: `${n}.sandbox.json`,
      filters: [{ name: 'JSON', extensions: ['json'] }]
    })
    if (pick.canceled || !pick.filePath) return { ok: false, canceled: true }
    await writeFile(pick.filePath, `${JSON.stringify(r.plan, null, 2)}\n`, 'utf8')
    return { ok: true, path: pick.filePath }
  })
  handle('plan:import', async () => {
    if (!win) return { ok: false, canceled: true }
    const pick = await dialog.showOpenDialog(win, {
      title: mt('plan.importTitle'),
      properties: ['openFile'],
      filters: [{ name: 'JSON', extensions: ['json'] }]
    })
    const file = pick.filePaths[0]
    if (pick.canceled || !file) return { ok: false, canceled: true }
    if ((await stat(file)).size > 1_000_000) return { ok: false, error: mt('plan.tooBig') }
    try {
      const plan = JSON.parse(await readFile(file, 'utf8'))
      await sbx.validatePlan(plan)
      const c = plan.create
      return {
        ok: true,
        plan: {
          create: {
            name: c.name,
            agent: c.agent,
            workspace: c.workspace,
            extraWorkspaces: c.extraWorkspaces,
            cpus: c.cpus,
            memory: c.memory,
            ports: c.ports,
            template: c.template,
            desktop: c.desktop === true
          },
          rules: plan.rules.map((r: { decision: 'allow' | 'deny'; resources: string }) => ({ decision: r.decision, resources: r.resources })),
          notes: Array.isArray(plan.notes) ? plan.notes.filter((x: unknown) => typeof x === 'string').slice(0, 20) : []
        }
      }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })
  handle('sbx:diagnose', () => sbx.diagnose())
  handle('sbx:daemonStart', () => sbx.daemonStart())
  handle('sbx:daemonRestart', () => sbx.daemonRestart())
  handle('sbx:logout', () => sbx.logout())
  handle('sbx:repairSocket', () => sbx.repairSocket())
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
  handle('sbx:agents', async () => (await sbx.agents()).filter((a) => !HIDDEN_AGENTS.includes(a)))
  handle('sbx:templates', () => sbx.templates())
  handle('secret:list', () => sbx.secretList())
  handle('secret:services', async () => (await sbx.secretServices()).filter((s) => !HIDDEN_SERVICES.includes(s)))
  handle('secret:set', (svc: string, value: string, s?: string, replace?: boolean) => sbx.secretSet(svc, value, s || undefined, !!replace))
  handle('secret:remove', (svc: string, s?: string) => sbx.secretRemove(svc, s || undefined))

  handle('policy:list', (s?: string) => sbx.policyList(s || undefined))
  handle('policy:add', (d, r, s?: string) => sbx.policyAdd(d, r, s || undefined))
  handle('policy:remove', (id: string, s?: string) => sbx.policyRemove(id, s || undefined))
  handle('policy:netmode', (n: unknown, m: unknown) => sbx.sandboxNetMode(n, m))
  handle('policy:log', (s?: string) => sbx.policyLog(s || undefined))
  handle('policy:approvals', (bg?: boolean) => sbx.approvals(!!bg))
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

  const extras = new Extras(sbx)
  const desktop = new Desktop(sbx)
  handle('desktop:ready', () => desktop.templateReady())
  handle('desktop:build', () => desktop.buildTemplate())
  handle('desktop:open', async (n: string) => {
    const r = await desktop.start(n, await extras.workdir(n), (p) => send('desktop:progress', p))
    if (!r.ok) return r
    await openDesktopWindow(n, r.url)
    return { ok: true }
  })
  // Download targets the user picked; only these may be shown in the file manager afterwards.
  const downloads = new Set<string>()
  handle('files:list', (n: string, dir: unknown) => extras.list(n, dir))
  handle('files:upload', (n: string, sources: unknown, dir: unknown) => extras.upload(n, sources, dir))
  handle('files:pickUpload', async (n: string, dir: unknown, folders?: boolean) => {
    if (!win) return []
    const r = await dialog.showOpenDialog(win, { properties: folders ? ['openDirectory', 'multiSelections'] : ['openFile', 'multiSelections'] })
    return r.canceled ? [] : extras.upload(n, r.filePaths, dir)
  })
  handle('files:download', async (n: string, path: unknown) => {
    if (!win) return { ok: false, code: null, stdout: '', stderr: '', cancelled: true }
    const norm = sandboxPath(path)
    const r = await dialog.showOpenDialog(win, { title: mt('files.saveTo'), properties: ['openDirectory', 'createDirectory'] })
    const dir = r.filePaths[0]
    if (r.canceled || !dir) return { ok: false, code: null, stdout: '', stderr: '', cancelled: true }
    const res = await extras.download(n, norm, dir)
    const dest = norm === '/' ? undefined : join(dir, posix.basename(norm))
    if (res.ok && dest) downloads.add(dest)
    return { ...res, dest }
  })
  ipcMain.on('files:reveal', (e, dest: unknown) => {
    if (e.sender === win?.webContents && typeof dest === 'string' && downloads.has(dest)) shell.showItemInFolder(dest)
  })
  handle('changes:status', (n: string) => extras.changes(n))
  handle('changes:diff', (n: string, f: unknown, u: unknown) => extras.diff(n, f, u))
  handle('storage:df', () => extras.storage())
  handle('storage:volumes', () => extras.volumes())
  handle('storage:volumeRemove', (n: unknown) => extras.volumeRemove(n))
  handle('mcp:list', () => extras.mcpList())
  handle('mcp:remove', (n: unknown) => extras.mcpRemove(n))
  handle('mcp:load', (n: unknown, s: unknown, l: unknown) => extras.mcpLoad(n, s, l === true))

  ipcMain.on('app:notify', (e, req: unknown) => {
    if (e.sender !== win?.webContents || !Notification.isSupported()) return
    const r = req as NotifyRequest
    if (!r || typeof r.title !== 'string' || typeof r.body !== 'string') return
    const route = validRoute(r.route)
    const n = new Notification({ title: r.title.slice(0, 120), body: r.body.slice(0, 300) })
    n.on('click', () => {
      if (!win) return
      if (win.isMinimized()) win.restore()
      win.show()
      win.focus()
      if (route) send('app:notifyClick', route)
    })
    n.show()
    if (!win.isFocused()) win.flashFrame(true)
  })
  ipcMain.on('app:badge', (e, count: unknown, png: unknown) => {
    if (e.sender !== win?.webContents || typeof count !== 'number' || !Number.isInteger(count) || count < 0) return
    // The icon says 99+ anyway; the number only has to stay sane for the screen reader text and the dock.
    const shown = Math.min(count, 999)
    if (process.platform === 'win32') {
      const ok = typeof png === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/=]{1,40000}$/.test(png)
      win.setOverlayIcon(shown > 0 && ok ? nativeImage.createFromDataURL(png) : null, shown > 0 ? mt('badge.text', { count: shown }) : '')
    } else app.setBadgeCount(shown)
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
  handle('app:notices', async (): Promise<Notices> => {
    const read = (p: string) => readFile(p, 'utf8').catch(() => null)
    const [own, third] = await Promise.all([read(licensePath()), read(noticesPath())])
    return { app: own?.trim() || null, entries: third ? parseNotices(third) : [] }
  })
  ipcMain.on('theme:set', (e, theme: unknown) => {
    if (e.sender !== win?.webContents || (theme !== 'dark' && theme !== 'light')) return
    currentTheme = theme
    applyChrome()
  })
  // The look is a renderer setting; the Windows 11 look also needs the window material and the matching native theme.
  handle('look:apply', (look: unknown, setting: unknown) => {
    if ((look !== 'classic' && look !== 'windows11') || (setting !== 'system' && setting !== 'dark' && setting !== 'light')) throw new Error('bad look')
    micaOn = look === 'windows11' && micaSupported()
    try {
      win?.setBackgroundMaterial(micaOn ? 'mica' : 'none')
    } catch {
      micaOn = false
    }
    // The material is dark or light by the native theme, so it has to follow the app's own theme setting.
    nativeTheme.themeSource = micaOn ? setting : 'system'
    applyChrome()
    return { mica: micaOn }
  })
  // The accent colour is only read, never changed. It is empty where the system has none.
  handle('app:accent', () => {
    try {
      return systemPreferences.getAccentColor()
    } catch {
      return ''
    }
  })
}

/** Third-party license notices: shipped next to the app (resources), in the project root while developing. */
function noticesPath(): string {
  return app.isPackaged ? join(process.resourcesPath, 'THIRD_PARTY_NOTICES.txt') : join(app.getAppPath(), 'THIRD_PARTY_NOTICES.txt')
}

/** Where a notification click may lead; anything else is dropped. */
function validRoute(r: unknown): NotifyRequest['route'] | undefined {
  if (!r || typeof r !== 'object') return undefined
  const o = r as Record<string, unknown>
  if (o.page === 'network') return { page: 'network' }
  if (o.page === 'terminals') return { page: 'terminals', term: typeof o.term === 'string' && /^t\d{1,6}$/.test(o.term) ? o.term : undefined }
  if (o.page === 'detail' && typeof o.name === 'string' && /^[A-Za-z0-9.-]{2,63}$/.test(o.name)) return { page: 'detail', name: o.name }
  return undefined
}

/** The app's own license (MIT), shipped as LICENSE.txt next to the notices. */
function licensePath(): string {
  return app.isPackaged ? join(process.resourcesPath, 'LICENSE.txt') : join(app.getAppPath(), 'LICENSE')
}

// One window per user: a second start brings the running one to the front and exits.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('browser-window-focus', () => win?.flashFrame(false))
  app.on('second-instance', () => {
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.focus()
  })

  hardenWebContents()

  app.whenReady().then(() => {
    app.setAppUserModelId(APP_ID)
    // Follow the system accent colour while the app runs (Windows and macOS only).
    try {
      systemPreferences.on('accent-color-changed' as never, ((_e: unknown, color: string) => send('accent:changed', color)) as never)
    } catch {
      /* not supported on this platform */
    }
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
