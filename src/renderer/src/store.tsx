import type { AppUpdateInfo, CmdResult, Health, Sandbox, SetupState, TerminalInfo, TerminalKind, UpdateInfo } from '@shared/types'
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
  exited?: number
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
  closeTerminal: (id: string) => void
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
const UPDATE_EVERY_MS = 12 * 60 * 60 * 1000

export function StoreProvider({ children }: { children: ReactNode }) {
  const [sandboxes, setSandboxes] = useState<Sandbox[]>([])
  const [health, setHealth] = useState<Health | null>(null)
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState<View>({ page: 'overview' })
  const [toasts, setToasts] = useState<Toast[]>([])
  const [busy, setBusy] = useState<Record<string, string>>({})
  const [terms, setTerms] = useState<TermTab[]>([])
  const [activeTerm, setActiveTerm] = useState<string | null>(null)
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
      setTerms((t) => [...t, { ...info, sandbox, kind }])
      setActiveTerm(info.id)
      void refresh(true)
    },
    [toast, refresh]
  )

  const closeTerminal = useCallback((id: string) => {
    api.termClose(id)
    setTerms((t) => {
      const idx = t.findIndex((x) => x.id === id)
      const next = t.filter((x) => x.id !== id)
      setActiveTerm((a) => (a === id ? (next[Math.max(0, idx - 1)]?.id ?? null) : a))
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
        if (tab?.kind === 'openai-oauth') setSecretsTick((n) => n + 1)
        setTerms((t) => t.map((x) => (x.id === id ? { ...x, exited: code } : x)))
      }),
    [refresh, checkSetup, checkUpdate]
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
        closeTerminal,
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
