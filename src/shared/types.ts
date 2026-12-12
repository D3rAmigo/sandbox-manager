// Types shared by main, preload and renderer.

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
  | { kind: 'daemon-down'; sbxPath: string; detail: string }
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
}

export interface RecreatePlan {
  create: CreateOptions
  /** Sandbox-scoped rules that were added by hand and will be re-added. */
  rules: { decision: 'allow' | 'deny'; resources: string }[]
  /** Facts that cannot be carried over, shown as warnings. */
  notes: string[]
}

export type TerminalKind =
  'agent' | 'agent-continue' | 'agent-args' | 'shell' | 'shell-root' | 'custom' | 'login' | 'install-sbx' | 'update-sbx' | 'openai-oauth'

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

export interface SetupState {
  sbxFound: boolean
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
  recreate(name: string, plan: RecreatePlan): Promise<CmdResult>
  diagnose(): Promise<CmdResult>
  daemonStart(): Promise<CmdResult>
  setupCheck(): Promise<SetupState>
  updateCheck(): Promise<UpdateInfo>
  appUpdateCheck(): Promise<AppUpdateInfo>
  /** Downloads and installs the app update, then restarts. Only after the user clicked. */
  appUpdateInstall(): Promise<{ ok: boolean; error?: string }>
  onAppUpdateProgress(cb: (p: AppUpdateProgress) => void): () => void
  policyInit(mode: PolicyMode): Promise<CmdResult>
  openExternal(url: string): void
  setLanguage(lang: 'de' | 'en'): void
  appInfo(): Promise<AppInfo>
  openNotices(): Promise<void>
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
  policyLog(sandbox?: string): Promise<{ ok: boolean; log: PolicyLog; error?: string }>
  approvals(): Promise<{ ok: boolean; approvals: Approval[]; error?: string }>
  approvalRespond(id: string, option: string): Promise<CmdResult>

  portList(name: string): Promise<{ ok: boolean; ports: PortMapping[]; error?: string }>
  portPublish(name: string, spec: string): Promise<CmdResult>
  portUnpublish(name: string, spec: string): Promise<CmdResult>

  activity(): Promise<ActivityEntry[]>
  clearActivity(): Promise<void>
  onActivity(cb: (entry: ActivityEntry) => void): () => void
  setTheme(theme: 'dark' | 'light'): void

  pickFolder(): Promise<string | null>

  termOpen(req: TerminalRequest): Promise<{ ok: boolean; info?: TerminalInfo; error?: string }>
  termWrite(id: string, data: string): void
  termResize(id: string, cols: number, rows: number): void
  termClose(id: string): void
  onTermData(cb: (id: string, data: string) => void): () => void
  onTermExit(cb: (id: string, code: number) => void): () => void
}
