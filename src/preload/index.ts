import type { ActivityEntry, SbxmApi } from '@shared/types'
import { contextBridge, type IpcRendererEvent, ipcRenderer, webUtils } from 'electron'

const inv = (ch: string, ...a: unknown[]) => ipcRenderer.invoke(ch, ...a)

function listen<T extends unknown[]>(channel: string, cb: (...args: T) => void): () => void {
  const fn = (_e: IpcRendererEvent, ...args: unknown[]) => cb(...(args as T))
  ipcRenderer.on(channel, fn)
  return () => ipcRenderer.removeListener(channel, fn)
}

const api: SbxmApi = {
  platform: process.platform,
  list: (bg) => inv('sbx:list', !!bg),
  inspect: (n) => inv('sbx:inspect', n),
  start: (n) => inv('sbx:start', n),
  stop: (n) => inv('sbx:stop', n),
  remove: (n) => inv('sbx:remove', n),
  create: (o) => inv('sbx:create', o),
  recreatePlan: (n) => inv('sbx:recreatePlan', n),
  recreate: (n, p) => inv('sbx:recreate', n, p),
  createFromPlan: (p) => inv('sbx:createFromPlan', p),
  exportPlan: (n) => inv('plan:export', n),
  importPlan: () => inv('plan:import'),
  diagnose: () => inv('sbx:diagnose'),
  daemonStart: () => inv('sbx:daemonStart'),
  daemonRestart: () => inv('sbx:daemonRestart'),
  logout: () => inv('sbx:logout'),
  repairSocket: () => inv('sbx:repairSocket'),
  desktopReady: () => inv('desktop:ready'),
  desktopBuild: () => inv('desktop:build'),
  desktopOpen: (name: string) => inv('desktop:open', name),
  setupCheck: () => inv('sbx:setupCheck'),
  updateCheck: () => inv('sbx:updateCheck'),
  appUpdateCheck: () => inv('app:updateCheck'),
  appUpdateInstall: () => inv('app:updateInstall'),
  onAppUpdateProgress: (cb) => listen('app:updateProgress', cb),
  onDesktopProgress: (cb) => listen('desktop:progress', cb),
  policyInit: (m) => inv('policy:init', m),
  openExternal: (url) => ipcRenderer.send('shell:openExternal', url),
  setLanguage: (lang) => ipcRenderer.send('lang:set', lang),
  appInfo: () => inv('app:info'),
  notices: () => inv('app:notices'),
  agents: () => inv('sbx:agents'),
  templates: () => inv('sbx:templates'),
  secretList: () => inv('secret:list'),
  secretServices: () => inv('secret:services'),
  secretSet: (svc, value, s, replace) => inv('secret:set', svc, value, s ?? '', !!replace),
  secretRemove: (svc, s) => inv('secret:remove', svc, s ?? ''),

  policyList: (s) => inv('policy:list', s ?? ''),
  policyAdd: (d, r, s) => inv('policy:add', d, r, s ?? ''),
  policyRemove: (id, s) => inv('policy:remove', id, s ?? ''),
  sandboxNetMode: (n, m) => inv('policy:netmode', n, m),
  policyLog: (s) => inv('policy:log', s ?? ''),
  approvals: (bg) => inv('policy:approvals', !!bg),
  approvalRespond: (id, o) => inv('policy:approvalRespond', id, o),

  portList: (n) => inv('port:list', n),
  portPublish: (n, s) => inv('port:publish', n, s),
  portUnpublish: (n, s) => inv('port:unpublish', n, s),

  activity: () => inv('activity:list'),
  clearActivity: () => inv('activity:clear'),
  onActivity: (cb) => listen<[ActivityEntry]>('activity:entry', cb),
  setTheme: (t) => ipcRenderer.send('theme:set', t),
  applyLook: (look, theme) => inv('look:apply', look, theme),
  accentColor: () => inv('app:accent'),
  onAccentChanged: (cb) => listen<[string]>('accent:changed', cb),

  pickFolder: () => inv('dialog:pickFolder'),

  termOpen: (req) => inv('term:open', req),
  termWrite: (id, data) => ipcRenderer.send('term:write', id, data),
  termResize: (id, c, r) => ipcRenderer.send('term:resize', id, c, r),
  termClose: (id) => ipcRenderer.send('term:close', id),
  onTermData: (cb) => listen<[string, string]>('term:data', cb),
  onTermExit: (cb) => listen<[string, number]>('term:exit', cb),

  filesList: (n, d) => inv('files:list', n, d),
  filesUpload: (n, s, d) => inv('files:upload', n, s, d),
  filesPickUpload: (n, d, folders) => inv('files:pickUpload', n, d, !!folders),
  filesDownload: (n, p) => inv('files:download', n, p),
  revealDownload: (dest) => ipcRenderer.send('files:reveal', dest),
  pathForFile: (file) => webUtils.getPathForFile(file),

  changes: (n) => inv('changes:status', n),
  diff: (n, f, u) => inv('changes:diff', n, f, !!u),

  storage: () => inv('storage:df'),
  volumes: () => inv('storage:volumes'),
  volumeRemove: (n) => inv('storage:volumeRemove', n),

  mcpList: () => inv('mcp:list'),
  mcpRemove: (n) => inv('mcp:remove', n),
  mcpLoad: (n, s, l) => inv('mcp:load', n, s, !!l),

  notify: (req) => ipcRenderer.send('app:notify', req),
  onNotifyClick: (cb) => listen('app:notifyClick', cb),
  setBadge: (count, png) => ipcRenderer.send('app:badge', count, png)
}

contextBridge.exposeInMainWorld('sbxm', api)
