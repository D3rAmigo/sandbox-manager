import type { Approval, AppUpdateInfo, CmdResult, Health, NotifyRequest, Sandbox, SetupState, TerminalInfo, TerminalKind, UpdateInfo } from '@shared/types'
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { t } from './i18n'
import { api, resultText } from './util'

export type View =
  | { page: 'overview' }
  | { page: 'detail'; name: string; tab?: string }
  | { page: 'terminals' }
  | { page: 'network' }
  | { page: 'activity' }
  | { page: 'credentials' }
  | { page: 'mcp' }
  | { page: 'storage' }
  | { page: 'settings' }

export interface Toast {
  id: number
  tone: 'ok' | 'bad' | 'info'
  title: string
  body?: string
}

/** Setup guide: open (as a dialog), minimized (while the user looks at another page) or closed. */
export interface GuideState {
  open: boolean
  minimized: boolean
  step: number
  /** The furthest step reached; the steps before it count as read. Kept across starts. */
  reached: number
}

const readReached = (): number => Math.max(0, Number(localStorage.getItem('guideReached')) || 0)

/** Moves to a step and remembers how far the user got. */
function toStep(g: GuideState, step: number): GuideState {
  const reached = Math.max(g.reached, step)
  if (reached !== g.reached) localStorage.setItem('guideReached', String(reached))
  return { ...g, step, reached }
}

export interface TermTab extends TerminalInfo {
  sandbox: string
  kind: TerminalKind
  /** The command line ('custom') or agent options ('agent-args') the tab was opened with. */
  extra?: string
  exited?: number
  /** The program rang the bell or sent a notification while the tab was not in front. */
  attention?: boolean
}

/** What it takes to open a tab again after a restart. */
interface SavedTab {
  sandbox: string
  kind: TerminalKind
  extra?: string
}
const RESTORABLE: TerminalKind[] = ['agent', 'agent-continue', 'agent-args', 'shell', 'shell-root', 'custom']

function readSaved(): SavedTab[] {
  try {
    const v = JSON.parse(localStorage.getItem('lastTerminals') ?? '[]') as SavedTab[]
    return Array.isArray(v) ? v.filter((t) => t && typeof t.sandbox === 'string' && RESTORABLE.includes(t.kind)).slice(0, 12) : []
  } catch {
    return []
  }
}

/** A small round badge with the number, for the Windows taskbar overlay. */
function badgePng(count: number): string | undefined {
  const c = document.createElement('canvas')
  c.width = c.height = 32
  const g = c.getContext('2d')
  if (!g) return undefined
  g.fillStyle = '#e5484d'
  g.beginPath()
  g.arc(16, 16, 16, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#fff'
  g.font = `bold ${count > 9 ? 16 : 20}px Segoe UI, sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(count > 99 ? '99+' : String(count), 16, 17)
  return c.toDataURL('image/png')
}

interface Store {
  sandboxes: Sandbox[]
  health: Health | null
  loading: boolean
  refresh: (background?: boolean) => Promise<void>
  view: View
  go: (v: View) => void
  toasts: Toast[]
  toast: (t: Omit<Toast, 'id'>) => void
  dismiss: (id: number) => void
  busy: Record<string, string>
  /** Runs an sbx action, shows a toast with the result and refreshes the list. */
  act: (key: string, label: string, fn: () => Promise<CmdResult>, okText?: string) => Promise<CmdResult>
  terms: TermTab[]
  activeTerm: string | null
  setActiveTerm: (id: string) => void
  /** extra is the command line for 'custom' and the agent options for 'agent-args'. */
  openTerminal: (sandbox: string, kind: TerminalKind, extra?: string) => Promise<void>
  /** Opens a global tab that is not bound to a sandbox, e.g. registering an MCP server. */
  openGlobalTerminal: (kind: TerminalKind, extra: { mcpName?: string; mcpUrl?: string }) => Promise<void>
  closeTerminal: (id: string) => void
  /** Second tab shown next to the active one, or null when the terminals are not split. */
  splitTerm: string | null
  setSplitTerm: (id: string | null) => void
  /** Tabs of the last session that can be opened again. */
  savedTerms: SavedTab[]
  restoreTerminals: () => Promise<void>
  /** Called by a terminal when its program rings the bell or sends an OSC 9/777 notification. */
  termAttention: (id: string, message?: string) => void
  /** Pending network approvals of all sandboxes, polled in the background. */
  approvals: Approval[]
  reloadApprovals: () => Promise<void>
  notifyOn: boolean
  setNotifyOn: (on: boolean) => void
  /** Move a dead sbx socket file away without asking (see main/sockrepair.ts). */
  autoRepairOn: boolean
  setAutoRepairOn: (on: boolean) => void
  repairSocket: () => Promise<void>
  /** Shows a system notification when the window is not in front (or always with force). */
  notify: (req: NotifyRequest, force?: boolean) => void
  paletteOpen: boolean
  setPaletteOpen: (open: boolean) => void
  setup: SetupState | null
  setupChecking: boolean
  /** Goes up when a sign-in that stores a secret ends, so the access page reloads. */
  secretsTick: number
  checkSetup: () => Promise<void>
  /** Newer Docker Sandboxes from winget; checked at start, twice a day and on request. */
  update: UpdateInfo | null
  updateChecking: boolean
  checkUpdate: () => Promise<void>
  /** Newer release of this app (GitHub); null while unchecked or switched off in the settings. */
  appUpdate: AppUpdateInfo | null
  appUpdatesOn: boolean
  setAppUpdatesOn: (on: boolean) => void
  guide: GuideState
  openGuide: (step?: number) => void
  setGuideStep: (step: number) => void
  minimizeGuide: () => void
  closeGuide: () => void
  theme: 'dark' | 'light'
  setTheme: (t: 'dark' | 'light') => void
}

const Ctx = createContext<Store | null>(null)
export const useStore = (): Store => useContext(Ctx)!

const POLL_MS = 4000
const APPROVALS_MS = 8000
const UPDATE_EVERY_MS = 12 * 60 * 60 * 1000

export function StoreProvider({ children }: { children: ReactNode }) {
  const [sandboxes, setSandboxes] = useState<Sandbox[]>([])
  const [health, setHealth] = useState<Health | null>(null)
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState<View>({ page: 'overview' })
  const [toasts, setToasts] = useState<Toast[]>([])
  const [busy, setBusy] = useState<Record<string, string>>({})
  const [terms, setTerms] = useState<TermTab[]>([])
  const [activeTerm, setActiveTermState] = useState<string | null>(null)
  const [splitTerm, setSplitTermState] = useState<string | null>(null)
  const [savedTerms, setSavedTerms] = useState<SavedTab[]>(readSaved)
  const [approvals, setApprovals] = useState<Approval[]>([])
  const [notifyOn, setNotifyOnState] = useState(() => localStorage.getItem('notify') !== 'off')
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [autoRepairOn, setAutoRepairOnState] = useState(() => localStorage.getItem('autoRepairSocket') === 'on')
  const notifyOnRef = useRef(notifyOn)
  const seenApprovals = useRef<Set<string> | null>(null)
  const viewRef = useRef<View>({ page: 'overview' })
  const [theme, setThemeState] = useState<'dark' | 'light'>(() => (localStorage.getItem('theme') === 'light' ? 'light' : 'dark'))
  const [setup, setSetup] = useState<SetupState | null>(null)
  const [setupChecking, setSetupChecking] = useState(false)
  const [secretsTick, setSecretsTick] = useState(0)
  const [update, setUpdate] = useState<UpdateInfo | null>(null)
  const [updateChecking, setUpdateChecking] = useState(false)
  const [appUpdate, setAppUpdate] = useState<AppUpdateInfo | null>(null)
  const [appUpdatesOn, setAppUpdatesOnState] = useState(() => localStorage.getItem('appUpdates') !== 'off')
  // The guide opens by itself on the very first start.
  const [guide, setGuide] = useState<GuideState>(() => ({ open: !localStorage.getItem('guideDone'), minimized: false, step: 0, reached: readReached() }))
  viewRef.current = view
  const lastJson = useRef('')
  const termsRef = useRef<TermTab[]>([])
  termsRef.current = terms
  const pending = useRef(0)
  const lastSetupCheck = useRef(0)
  const requested = useRef(0)
  const applied = useRef(0)

  const refresh = useCallback(async (background = false) => {
    // Polling skips a tick while any list call is still running; explicit refreshes always run.
    if (background && pending.current > 0) return
    const seq = ++requested.current
    pending.current++
    try {
      const r = await api.list(background)
      // An older answer that arrives late must not overwrite a newer one.
      if (seq < applied.current) return
      applied.current = seq
      // Only touch state when something changed, so polling never re-renders (or flickers).
      const json = JSON.stringify(r)
      if (json !== lastJson.current) {
        lastJson.current = json
        setSandboxes(r.sandboxes)
        setHealth(r.health)
      }
    } finally {
      pending.current--
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh(false)
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh(true)
    }, POLL_MS)
    return () => clearInterval(t)
  }, [refresh])

  const checkSetup = useCallback(async () => {
    setSetupChecking(true)
    lastSetupCheck.current = Date.now()
    try {
      setSetup(await api.setupCheck())
    } finally {
      setSetupChecking(false)
    }
  }, [])

  const checkUpdate = useCallback(async () => {
    setUpdateChecking(true)
    try {
      const [u, a] = await Promise.all([api.updateCheck(), appUpdatesOnRef.current ? api.appUpdateCheck() : Promise.resolve(null)])
      setUpdate(u)
      setAppUpdate(a)
    } finally {
      setUpdateChecking(false)
    }
  }, [])

  const appUpdatesOnRef = useRef(appUpdatesOn)
  const setAppUpdatesOn = useCallback((on: boolean) => {
    appUpdatesOnRef.current = on
    setAppUpdatesOnState(on)
    localStorage.setItem('appUpdates', on ? 'on' : 'off')
    if (on) void api.appUpdateCheck().then(setAppUpdate)
    else setAppUpdate(null)
  }, [])

  // winget takes a few seconds and touches the network: start late, then twice a day.
  useEffect(() => {
    const first = setTimeout(() => void checkUpdate(), 8000)
    const every = setInterval(() => void checkUpdate(), UPDATE_EVERY_MS)
    return () => {
      clearTimeout(first)
      clearInterval(every)
    }
  }, [checkUpdate])

  // Signing in or out happens outside the app too: look again when the window gets focus,
  // at most once a minute (sbx diagnose takes about a second).
  useEffect(() => {
    const onFocus = () => {
      if (Date.now() - lastSetupCheck.current > 60_000) void checkSetup()
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [checkSetup])

  // First-run checks once at start; again whenever sbx changes between missing/present/daemon down.
  const healthKind = health?.kind
  useEffect(() => {
    if (healthKind) void checkSetup()
  }, [healthKind, checkSetup])

  const notify = useCallback((req: NotifyRequest, force = false) => {
    if (!notifyOnRef.current) return
    if (force || !document.hasFocus()) api.notify(req)
  }, [])
  const setNotifyOn = useCallback((on: boolean) => {
    notifyOnRef.current = on
    setNotifyOnState(on)
    localStorage.setItem('notify', on ? 'on' : 'off')
  }, [])

  // Pending approvals: polled also while the window is in the background, so a sandbox
  // waiting for a network decision can ask for it with a notification.
  const reloadApprovals = useCallback(async () => {
    const r = await api.approvals(true)
    if (!r.ok) return
    setApprovals((old) => (JSON.stringify(old) === JSON.stringify(r.approvals) ? old : r.approvals))
    const seen = seenApprovals.current
    seenApprovals.current = new Set(r.approvals.map((a) => a.id))
    if (!seen) return // the first answer only sets what is already known
    for (const a of r.approvals) {
      if (seen.has(a.id)) continue
      notify({
        title: t('notify.approvalTitle'),
        body: a.sandbox_name ? t('notify.approvalBody', { name: a.sandbox_name, host: a.title }) : a.title,
        route: { page: 'network' }
      })
    }
  }, [notify])
  const healthOk = health?.kind === 'ok'
  useEffect(() => {
    if (!healthOk) return
    void reloadApprovals()
    const i = setInterval(() => void reloadApprovals(), APPROVALS_MS)
    return () => clearInterval(i)
  }, [healthOk, reloadApprovals])

  useEffect(
    () =>
      api.onNotifyClick((route) => {
        if (!route) return
        if (route.page === 'terminals') {
          setView({ page: 'terminals' })
          if (route.term && termsRef.current.some((x) => x.id === route.term)) setActiveTermState(route.term)
        } else setView(route)
      }),
    []
  )

  const setAutoRepairOn = useCallback((on: boolean) => {
    setAutoRepairOnState(on)
    localStorage.setItem('autoRepairSocket', on ? 'on' : 'off')
  }, [])

  const toast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = Date.now() + Math.random()
    setToasts((ts) => [...ts.slice(-4), { ...t, id }])
    setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), t.tone === 'bad' ? 9000 : 4500)
  }, [])
  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((x) => x.id !== id)), [])

  const act = useCallback(
    async (key: string, label: string, fn: () => Promise<CmdResult>, okText?: string) => {
      setBusy((b) => ({ ...b, [key]: label }))
      try {
        let r: CmdResult
        try {
          r = await fn()
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err)
          r = { ok: false, code: null, stdout: '', stderr: msg, error: msg }
        }
        if (r.ok) toast({ tone: 'ok', title: okText ?? t('act.done', { label }) })
        else toast({ tone: 'bad', title: t('act.failed', { label }), body: resultText(r) })
        return r
      } finally {
        setBusy((b) => {
          const n = { ...b }
          delete n[key]
          return n
        })
        void refresh(false)
      }
    },
    [toast, refresh]
  )

  const repairSocket = useCallback(async () => {
    await act('daemon', t('repair.label'), () => api.repairSocket(), t('repair.done'))
  }, [act])

  // With the setting on, the repair runs by itself, at most once a minute so a repair that
  // does not help cannot loop.
  const lastAutoRepair = useRef(0)
  const stuck = health?.kind === 'daemon-down' && !!health.stuckSocket
  useEffect(() => {
    if (!stuck || !autoRepairOn || Date.now() - lastAutoRepair.current < 60000) return
    lastAutoRepair.current = Date.now()
    void repairSocket()
  }, [stuck, autoRepairOn, repairSocket])

  const openTerminal = useCallback(
    async (sandbox: string, kind: TerminalKind, extra?: string) => {
      setView({ page: 'terminals' })
      const r = await api.termOpen({
        sandbox,
        kind,
        command: kind === 'custom' ? extra : undefined,
        args: kind === 'agent-args' ? extra : undefined,
        cols: 120,
        rows: 32
      })
      if (!r.ok || !r.info) {
        toast({ tone: 'bad', title: t('term.openFailed'), body: r.error })
        return
      }
      const info = r.info
      setTerms((t) => [...t, { ...info, sandbox, kind, extra }])
      setActiveTermState(info.id)
      void refresh(true)
    },
    [toast, refresh]
  )

  const openGlobalTerminal = useCallback(
    async (kind: TerminalKind, extra: { mcpName?: string; mcpUrl?: string }) => {
      setView({ page: 'terminals' })
      const r = await api.termOpen({ sandbox: '', kind, ...extra, cols: 120, rows: 32 })
      if (!r.ok || !r.info) {
        toast({ tone: 'bad', title: t('term.openFailed'), body: r.error })
        return
      }
      const info = r.info
      setTerms((t) => [...t, { ...info, sandbox: '', kind }])
      setActiveTermState(info.id)
    },
    [toast]
  )

  // Remember the open sandbox tabs, so they can be opened again after a restart.
  useEffect(() => {
    if (terms.length === 0) return
    const list = terms.filter((x) => RESTORABLE.includes(x.kind) && x.exited === undefined).map(({ sandbox, kind, extra }) => ({ sandbox, kind, extra }))
    localStorage.setItem('lastTerminals', JSON.stringify(list))
  }, [terms])

  const restoreTerminals = useCallback(async () => {
    const list = savedTerms
    setSavedTerms([])
    for (const s of list) await openTerminal(s.sandbox, s.kind, s.extra)
  }, [savedTerms, openTerminal])

  const setActiveTerm = useCallback((id: string) => {
    setActiveTermState(id)
    setSplitTermState((s) => (s === id ? null : s))
    setTerms((ts) => (ts.some((x) => x.id === id && x.attention) ? ts.map((x) => (x.id === id ? { ...x, attention: false } : x)) : ts))
  }, [])

  const setSplitTerm = useCallback((id: string | null) => {
    setSplitTermState(id)
    if (id) setTerms((ts) => (ts.some((x) => x.id === id && x.attention) ? ts.map((x) => (x.id === id ? { ...x, attention: false } : x)) : ts))
  }, [])

  const termAttention = useCallback(
    (id: string, message?: string) => {
      const tab = termsRef.current.find((x) => x.id === id)
      if (!tab) return
      const inFront = document.hasFocus() && viewRef.current.page === 'terminals' && (activeRef.current === id || splitRef.current === id)
      if (!inFront) setTerms((ts) => ts.map((x) => (x.id === id ? { ...x, attention: true } : x)))
      notify({
        title: t('notify.termTitle', { title: tab.title }),
        body: message?.trim() || t('notify.termBody'),
        route: { page: 'terminals', term: id }
      })
    },
    [notify]
  )
  const activeRef = useRef<string | null>(null)
  activeRef.current = activeTerm
  const splitRef = useRef<string | null>(null)
  splitRef.current = splitTerm

  // Taskbar or dock badge: approvals waiting plus terminals that asked for attention.
  const attentionCount = approvals.length + terms.filter((x) => x.attention).length
  useEffect(() => {
    api.setBadge(attentionCount, attentionCount > 0 && api.platform === 'win32' ? badgePng(attentionCount) : undefined)
  }, [attentionCount])

  const closeTerminal = useCallback((id: string) => {
    api.termClose(id)
    setSplitTermState((s) => (s === id ? null : s))
    setTerms((t) => {
      const idx = t.findIndex((x) => x.id === id)
      const next = t.filter((x) => x.id !== id)
      if (next.length === 0) localStorage.removeItem('lastTerminals')
      setActiveTermState((a) => (a === id ? (next[Math.max(0, idx - 1)]?.id ?? null) : a))
      return next
    })
  }, [])

  useEffect(
    () =>
      api.onTermExit((id, code) => {
        const tab = termsRef.current.find((x) => x.id === id)
        // After signing in or installing sbx, look again so the setup banner updates by itself.
        if (tab && (tab.kind === 'login' || tab.kind === 'install-sbx' || tab.kind === 'update-sbx')) {
          void refresh(false)
          void checkSetup()
          // Bring a minimized guide back to the step that started this tab.
          setGuide((g) => (g.open && g.minimized ? { ...g, minimized: false } : g))
        }
        if (tab?.kind === 'install-sbx' || tab?.kind === 'update-sbx') void checkUpdate()
        if (tab?.kind === 'openai-oauth' || tab?.kind === 'mcp-add') setSecretsTick((n) => n + 1)
        if (tab && (tab.kind === 'agent' || tab.kind === 'agent-continue' || tab.kind === 'agent-args')) {
          notify({
            title: t('notify.agentEndedTitle', { name: tab.sandbox }),
            body: t('notify.agentEndedBody', { code }),
            route: { page: 'terminals', term: id }
          })
        }
        setTerms((t) => t.map((x) => (x.id === id ? { ...x, exited: code } : x)))
      }),
    [refresh, checkSetup, checkUpdate, notify]
  )

  const openGuide = useCallback((step = 0) => setGuide((g) => toStep({ ...g, open: true, minimized: false }, step)), [])
  const setGuideStep = useCallback((step: number) => setGuide((g) => toStep(g, step)), [])
  const minimizeGuide = useCallback(() => setGuide((g) => ({ ...g, minimized: true })), [])
  const closeGuide = useCallback(() => {
    localStorage.setItem('guideDone', '1')
    setGuide((g) => ({ ...g, open: false, minimized: false }))
  }, [])

  const setTheme = useCallback((t: 'dark' | 'light') => {
    setThemeState(t)
    localStorage.setItem('theme', t)
  }, [])
  useEffect(() => {
    document.documentElement.classList.toggle('light', theme === 'light')
    api.setTheme(theme)
  }, [theme])

  return (
    <Ctx.Provider
      value={{
        sandboxes,
        health,
        loading,
        refresh,
        view,
        go: setView,
        toasts,
        toast,
        dismiss,
        busy,
        act,
        terms,
        activeTerm,
        setActiveTerm,
        openTerminal,
        openGlobalTerminal,
        closeTerminal,
        autoRepairOn,
        setAutoRepairOn,
        repairSocket,
        splitTerm,
        setSplitTerm,
        savedTerms,
        restoreTerminals,
        termAttention,
        approvals,
        reloadApprovals,
        notifyOn,
        setNotifyOn,
        notify,
        paletteOpen,
        setPaletteOpen,
        setup,
        setupChecking,
        secretsTick,
        checkSetup,
        update,
        updateChecking,
        checkUpdate,
        appUpdate,
        appUpdatesOn,
        setAppUpdatesOn,
        guide,
        openGuide,
        setGuideStep,
        minimizeGuide,
        closeGuide,
        theme,
        setTheme
      }}
    >
      {children}
    </Ctx.Provider>
  )
}
