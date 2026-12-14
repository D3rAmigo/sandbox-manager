// Types shared by main, preload and renderer.

import type { Notices } from './notices'
import type { StorageSandbox } from './storage'

export interface PortMapping {
  host_ip?: string
  host_port?: number
  sandbox_port: number
  protocol?: string
  inactive?: boolean
}

export interface Sandbox {
  name: string
  id: string
  agent: string
  status: string
  created_at?: string
  last_used_at?: string
  workspaces: string[]
  mounts: string[]
  ports: PortMapping[]
  /** Only reported by `sbx ls` when set at creation. */
  cpus?: number
  memory?: string
}

export interface CmdResult {
  ok: boolean
  code: number | null
  stdout: string
  stderr: string
  /** Set when sbx could not be started at all (e.g. not found). */
  error?: string
}

export interface ActivityEntry {
  id: number
  ts: string
  kind: 'cmd' | 'terminal'
  args: string[]
  code: number | null
  stdout: string
  stderr: string
  durationMs: number
  background: boolean
  running?: boolean
}

export type Health =
  | { kind: 'ok'; version: string; sbxPath: string }
  | { kind: 'missing'; sbxPath: string; detail: string }
  /** stuckSocket: the daemon cannot start because of a dead socket file the app can move away (Windows). */
  | { kind: 'daemon-down'; sbxPath: string; detail: string; stuckSocket?: boolean }
  | { kind: 'error'; sbxPath: string; detail: string }

export interface ListResult {
  health: Health
  sandboxes: Sandbox[]
}

export interface PolicyRule {
  id: string
  name: string
  policy_id?: string
  scope: string
  applies_to?: string
  resource_type: string
  decision: 'allow' | 'deny' | string
  resources: string[]
  origin?: string
  layer?: string
  status?: string
  editable?: boolean
  sandbox_id?: string
  provenance?: { created_via?: string; source?: string }
  actions?: string[]
}

export interface PolicyLogEntry {
  sandbox_id: string
  host: string
  proxy_type?: string
  rule?: string
  reason?: string
  count?: number
  first_seen?: string
  last_seen?: string
}

export interface PolicyLog {
  allowed: PolicyLogEntry[]
  blocked: PolicyLogEntry[]
}

export interface Approval {
  id: string
  created_at?: string
  title: string
  detail?: string
  sandbox_name?: string
  options: { id: string; label: string }[]
}

export interface CreateOptions {
  name: string
  agent: string
  workspace?: string
  extraWorkspaces: string[]
  cpus?: number
  memory?: string
  ports: string[]
  template?: string
  /** Linux desktop: shell agent from the desktop template, noVNC published on 127.0.0.1. */
  desktop?: boolean
}

export type DesktopOpenResult = { ok: true } | { ok: false; error: string }

export interface RecreatePlan {
  create: CreateOptions
  /** Sandbox-scoped rules that were added by hand and will be re-added. */
  rules: { decision: 'allow' | 'deny'; resources: string }[]
  /** Facts that cannot be carried over, shown as warnings. */
  notes: string[]
}

export type TerminalKind =
  | 'agent'
  | 'agent-continue'
  | 'agent-args'
  | 'shell'
  | 'shell-root'
  | 'custom'
  | 'login'
  | 'install-sbx'
  | 'update-sbx'
  | 'openai-oauth'
  | 'mcp-add'
  | 'enable-hypervisor'
  | 'mcp-gateway-secret'
  | 'mcp-gateway-add'

/** One entry of a folder inside a sandbox. */
export interface FileEntry {
  name: string
  dir: boolean
}

export interface FileListResult {
  ok: boolean
  /** The folder that was listed (the sandbox's working folder when none was asked for). */
  path: string
  entries: FileEntry[]
  error?: string
}

/** A changed file from `git status` inside the sandbox. status is git's two-letter XY code. */
export interface ChangedFile {
  path: string
  status: string
  untracked: boolean
}

export interface ChangesResult {
  ok: boolean
  /** Working folder inside the sandbox. */
  dir?: string
  branch?: string
  files: ChangedFile[]
  notRepo?: boolean
  notRunning?: boolean
  error?: string
}

/** A name with an optional one-line description, for lists sbx prints without a fixed schema. */
export interface NamedList {
  name: string
  detail: string
}

export type McpServer = NamedList

/** A system notification the renderer asks for; route says where a click leads. */
export interface NotifyRequest {
  title: string
  body: string
  route?: { page: 'network' } | { page: 'terminals'; term?: string } | { page: 'detail'; name: string }
}

/** A stored credential from `sbx secret ls --json`; the value itself never leaves the main process. */
export interface SecretEntry {
  service: string
  /** undefined for global secrets */
  sandbox?: string
  /** true for OAuth sign-ins, false for API keys and tokens */
  oauth: boolean
}

export interface SecretList {
  ok: boolean
  secrets: SecretEntry[]
  error?: string
}

/** One check from `sbx diagnose --json`. */
export interface SetupCheck {
  id: string
  name: string
  status: 'pass' | 'warn' | 'fail' | 'skip' | string
  message: string
  detail?: string
  hint?: string
}

/** Windows only: is a hypervisor running (needed by sandboxes)? See src/main/hypervisor.ts. */
export type HypervisorState = 'ok' | 'off' | 'bios' | 'unknown'

export interface SetupState {
  sbxFound: boolean
  /** Only on Windows. */
  hypervisor?: HypervisorState
  sbxPath: string
  /** winget on Windows, Homebrew on macOS, if found (installs Docker Sandboxes); null on Linux. */
  installer: string | null
  checks: SetupCheck[]
  error?: string
}

export type PolicyMode = 'balanced' | 'allow-all' | 'deny-all'

export interface TerminalRequest {
  /** Not used for the kinds 'login' and 'install-sbx'. */
  sandbox: string
  kind: TerminalKind
  /** Only for kind 'custom': the command line run by bash -lc inside the sandbox. */
  command?: string
  /** Only for kind 'agent-args': arguments passed to the agent after `--`, split like a shell would. */
  args?: string
  /** Only for kind 'mcp-add': name and address of the MCP server to register. */
  mcpName?: string
  mcpUrl?: string
  /** Only for the kinds 'mcp-gateway-secret' and 'mcp-gateway-add': port of the local gateway on this PC. */
  mcpPort?: number
  cols: number
  rows: number
}

export interface TerminalInfo {
  id: string
  title: string
}

export interface AppInfo {
  version: string
  electron: string
  sbxPath: string
  noticesAvailable: boolean
  /** The user's home folder, to warn before it or a folder above it is mounted into a sandbox. */
  home: string
  /** process.platform of the main process. */
  platform: string
}

/** A newer release of this app on GitHub. off: no repository configured, so the app never asks. */
export interface AppUpdateInfo {
  state: 'current' | 'available' | 'unknown' | 'off'
  current: string
  latest?: string
  /** Release page on github.com, opened in the browser. */
  url?: string
  checkedAt: string
  error?: string
  /** This copy can download and install the update itself (Windows installer, Linux deb). */
  canInstall?: boolean
}

/**
 * Progress of opening a desktop sandbox. `percent` is where the step starts and `to` where it ends: the
 * window lets the bar creep towards `to` while the step runs, because sbx reports nothing in between.
 */
export interface DesktopProgress {
  name: string
  phase: 'sandbox' | 'setup' | 'wait' | 'done' | 'failed'
  percent: number
  to: number
}

/** Progress of an app update the user started. */
export interface AppUpdateProgress {
  phase: 'download' | 'install'
  percent: number
}

/**
 * Whether a newer Docker Sandboxes is available (winget on Windows, Docker's GitHub releases elsewhere).
 * unmanaged: Windows only; sbx was not installed with winget, so the app cannot tell or update it.
 */
export interface UpdateInfo {
  state: 'current' | 'available' | 'unmanaged' | 'unknown'
  current?: string
  latest?: string
  /** The app can run the update (winget, Homebrew or apt installed this sbx). */
  managed?: boolean
  checkedAt: string
  error?: string
}

/** The API the preload script exposes as window.sbxm. */
export interface SbxmApi {
  /** process.platform, for texts and the title bar layout. */
  readonly platform: string
  list(background?: boolean): Promise<ListResult>
  inspect(name: string): Promise<CmdResult & { data?: Record<string, unknown> }>
  start(name: string): Promise<CmdResult>
  stop(name: string): Promise<CmdResult>
  remove(name: string): Promise<CmdResult>
  create(opts: CreateOptions): Promise<CmdResult>
  recreatePlan(name: string): Promise<{ ok: boolean; plan?: RecreatePlan; error?: string }>
  /** Creates a sandbox from a plan read from a file; fails if the name is taken. */
  createFromPlan(plan: RecreatePlan): Promise<CmdResult>
  /** Saves a sandbox's settings to a file the user picks. */
  exportPlan(name: string): Promise<{ ok: boolean; canceled?: boolean; path?: string; error?: string }>
  /** Reads and checks a settings file the user picks. */
  importPlan(): Promise<{ ok: boolean; canceled?: boolean; plan?: RecreatePlan; error?: string }>
  recreate(name: string, plan: RecreatePlan): Promise<CmdResult>
  diagnose(): Promise<CmdResult>
  daemonStart(): Promise<CmdResult>
  daemonRestart(): Promise<CmdResult>
  /** Signs out of Docker; sbx stops all running local sandboxes first. */
  logout(): Promise<CmdResult>
  /** Moves the dead socket file out of sandboxd's way, then starts the daemon. */
  repairSocket(): Promise<CmdResult>
  /** Is the desktop template built? */
  desktopReady(): Promise<boolean>
  /** Builds the desktop template (several minutes, downloads from Debian). */
  desktopBuild(): Promise<CmdResult>
  /** Starts the desktop of a sandbox and shows it in its own window. */
  desktopOpen(name: string): Promise<DesktopOpenResult>
  setupCheck(): Promise<SetupState>
  updateCheck(): Promise<UpdateInfo>
  appUpdateCheck(): Promise<AppUpdateInfo>
  /** Downloads and installs the app update, then restarts. Only after the user clicked. */
  appUpdateInstall(): Promise<{ ok: boolean; error?: string }>
  onAppUpdateProgress(cb: (p: AppUpdateProgress) => void): () => void
  onDesktopProgress(cb: (p: DesktopProgress) => void): () => void
  policyInit(mode: PolicyMode): Promise<CmdResult>
  openExternal(url: string): void
  setLanguage(lang: 'de' | 'en'): void
  appInfo(): Promise<AppInfo>
  /** The app's license and the third-party notices, read by the main process for the license dialog. */
  notices(): Promise<Notices>
  agents(): Promise<string[]>
  templates(): Promise<string[]>

  secretList(): Promise<SecretList>
  secretServices(): Promise<string[]>
  /** The value goes to sbx on stdin, never as an argument. replace overwrites an existing secret. */
  secretSet(service: string, value: string, sandbox?: string, replace?: boolean): Promise<CmdResult>
  secretRemove(service: string, sandbox?: string): Promise<CmdResult>

  policyList(sandbox?: string): Promise<{ ok: boolean; rules: PolicyRule[]; error?: string }>
  policyAdd(decision: 'allow' | 'deny', resources: string, sandbox?: string): Promise<CmdResult>
  policyRemove(id: string, sandbox?: string): Promise<CmdResult>
  /** Sandbox-wide network mode: `**` allow or block for this one sandbox, or none (follows the global policy). */
  sandboxNetMode(name: string, mode: 'global' | 'allow' | 'deny'): Promise<CmdResult>
  policyLog(sandbox?: string): Promise<{ ok: boolean; log: PolicyLog; error?: string }>
  approvals(background?: boolean): Promise<{ ok: boolean; approvals: Approval[]; error?: string }>
  approvalRespond(id: string, option: string): Promise<CmdResult>

  portList(name: string): Promise<{ ok: boolean; ports: PortMapping[]; error?: string }>
  portPublish(name: string, spec: string): Promise<CmdResult>
  portUnpublish(name: string, spec: string): Promise<CmdResult>

  activity(): Promise<ActivityEntry[]>
  clearActivity(): Promise<void>
  onActivity(cb: (entry: ActivityEntry) => void): () => void
  setTheme(theme: 'dark' | 'light'): void
  /** Windows 11 look: sets the Mica material and returns whether it is active on this system. */
  applyLook(look: 'classic' | 'windows11', theme: 'system' | 'dark' | 'light'): Promise<{ mica: boolean }>
  /** System accent colour as RRGGBBAA, empty when there is none. */
  accentColor(): Promise<string>
  onAccentChanged(cb: (color: string) => void): () => void

  pickFolder(): Promise<string | null>

  termOpen(req: TerminalRequest): Promise<{ ok: boolean; info?: TerminalInfo; error?: string }>
  termWrite(id: string, data: string): void
  termResize(id: string, cols: number, rows: number): void
  termClose(id: string): void
  onTermData(cb: (id: string, data: string) => void): () => void
  onTermExit(cb: (id: string, code: number) => void): () => void

  /** Files inside a sandbox; dir '' means the sandbox's working folder. */
  filesList(name: string, dir: string): Promise<FileListResult>
  /** Copies host files or folders (paths from drag and drop) into dir. */
  filesUpload(name: string, sources: string[], dir: string): Promise<CmdResult[]>
  /** Lets the user pick files on the host, then copies them into dir. Empty when cancelled. */
  filesPickUpload(name: string, dir: string, folders?: boolean): Promise<CmdResult[]>
  /** Lets the user pick a host folder, then copies path there. dest is the copied file or folder. */
  filesDownload(name: string, path: string): Promise<CmdResult & { dest?: string; cancelled?: boolean }>
  /** Shows a file the app just downloaded in Explorer, Finder or the file manager. */
  revealDownload(dest: string): void
  /** The host path of a dropped file (Electron no longer puts it on File objects). */
  pathForFile(file: File): string

  changes(name: string): Promise<ChangesResult>
  diff(name: string, file: string, untracked: boolean): Promise<{ ok: boolean; diff: string; truncated?: boolean; error?: string }>

  storage(): Promise<{ ok: boolean; text: string; sandboxes?: StorageSandbox[]; error?: string }>
  volumes(): Promise<{ ok: boolean; volumes: NamedList[]; error?: string }>
  volumeRemove(name: string): Promise<CmdResult>

  mcpList(): Promise<{ ok: boolean; servers: McpServer[]; error?: string }>
  mcpRemove(name: string): Promise<CmdResult>
  mcpLoad(name: string, sandbox: string, load: boolean): Promise<CmdResult>

  notify(req: NotifyRequest): void
  onNotifyClick(cb: (route: NotifyRequest['route']) => void): () => void
  /** Number on the taskbar or dock icon; png is a small rendered badge for Windows. 0 removes it. */
  setBadge(count: number, png?: string): void
}
