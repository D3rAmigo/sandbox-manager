import type { ActivityEntry, SbxmApi } from '@shared/types'
import { contextBridge, type IpcRendererEvent, ipcRenderer } from 'electron'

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
  diagnose: () => inv('sbx:diagnose'),
  daemonStart: () => inv('sbx:daemonStart'),
  setupCheck: () => inv('sbx:setupCheck'),
  updateCheck: () => inv('sbx:updateCheck'),
  appUpdateCheck: () => inv('app:updateCheck'),
  appUpdateInstall: () => inv('app:updateInstall'),
  onAppUpdateProgress: (cb) => listen('app:updateProgress', cb),
  policyInit: (m) => inv('policy:init', m),
  openExternal: (url) => ipcRenderer.send('shell:openExternal', url),
  setLanguage: (lang) => ipcRenderer.send('lang:set', lang),
  appInfo: () => inv('app:info'),
  openNotices: () => inv('app:openNotices'),
  agents: () => inv('sbx:agents'),
  templates: () => inv('sbx:templates'),
  secretList: () => inv('secret:list'),
  secretServices: () => inv('secret:services'),
  secretSet: (svc, value, s, replace) => inv('secret:set', svc, value, s ?? '', !!replace),
  secretRemove: (svc, s) => inv('secret:remove', svc, s ?? ''),

  policyList: (s) => inv('policy:list', s ?? ''),
  policyAdd: (d, r, s) => inv('policy:add', d, r, s ?? ''),
  policyRemove: (id, s) => inv('policy:remove', id, s ?? ''),
  policyLog: (s) => inv('policy:log', s ?? ''),
  approvals: () => inv('policy:approvals'),
  approvalRespond: (id, o) => inv('policy:approvalRespond', id, o),

  portList: (n) => inv('port:list', n),
  portPublish: (n, s) => inv('port:publish', n, s),
  portUnpublish: (n, s) => inv('port:unpublish', n, s),

  activity: () => inv('activity:list'),
  clearActivity: () => inv('activity:clear'),
  onActivity: (cb) => listen<[ActivityEntry]>('activity:entry', cb),
  setTheme: (t) => ipcRenderer.send('theme:set', t),

  pickFolder: () => inv('dialog:pickFolder'),

  termOpen: (req) => inv('term:open', req),
  termWrite: (id, data) => ipcRenderer.send('term:write', id, data),
  termResize: (id, c, r) => ipcRenderer.send('term:resize', id, c, r),
  termClose: (id) => ipcRenderer.send('term:close', id),
  onTermData: (cb) => listen<[string, string]>('term:data', cb),
  onTermExit: (cb) => listen<[string, number]>('term:exit', cb)
}

contextBridge.exposeInMainWorld('sbxm', api)
