import { docsSectionFor, docsUrl } from '@shared/docs'
import {
  BookOpen,
  Boxes,
  CircleCheck,
  CircleX,
  Compass,
  Download,
  HardDrive,
  History,
  Info,
  KeyRound,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  SquareTerminal,
  X
} from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { ActivityPage } from './components/Activity'
import { AppIcon } from './components/AppIcon'
import { CredentialsPage } from './components/Credentials'
import { DesktopProgressCard } from './components/DesktopProgress'
import { Detail } from './components/Detail'
import { DialogsProvider } from './components/dialogs'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Guide } from './components/Guide'
import { McpPage } from './components/Mcp'
import { NetworkPage } from './components/Network'
import { Overview } from './components/Overview'
import { Palette } from './components/Palette'
import { SettingsPage } from './components/Settings'
import { useConfirmInstall } from './components/Setup'
import { StatusMenu, useAppUpdateInstall } from './components/StatusMenu'
import { StoragePage } from './components/Storage'
import { Terminals } from './components/Terminals'
import { Button, cx, InfoBar } from './components/ui'
import { I18nProvider, useI18n } from './i18n'
import { StoreProvider, useStore, type View } from './store'
import { api } from './util'

/** macOS draws its window buttons at the left of the title bar, Windows and Linux at the right. */
const isMac = api.platform === 'darwin'

function TitleBar() {
  const { t } = useI18n()
  const { setPaletteOpen } = useStore()
  return (
    <div className={cx('drag flex h-12 shrink-0 items-center gap-2.5', isMac ? 'pr-3.5 pl-[84px]' : 'pr-[150px] pl-3.5')}>
      <AppIcon className="size-7 shrink-0" />
      <span className="shrink-0 text-[13px] font-semibold">{t('app.name')}</span>
      <div className="min-w-6 flex-1" />
      <button
        id="sbxm-search"
        type="button"
        onClick={() => setPaletteOpen(true)}
        className="no-drag flex h-8 w-full min-w-56 max-w-[560px] flex-[3] items-center gap-2 rounded-md border border-line bg-surface-2/60 px-2.5 text-[13px] text-muted hover:border-line-strong hover:text-fg"
      >
        <Search className="size-3.5" />
        <span className="flex-1 text-left">{t('palette.open')}</span>
        <kbd className="rounded border border-line px-1 text-[10.5px]">{isMac ? '⌘K' : t('palette.key')}</kbd>
      </button>
      <div className="min-w-6 flex-1" />
      <StatusMenu />
    </div>
  )
}

type NavMode = 'stack' | 'row' | 'icon'

function NavItem({
  icon,
  label,
  active,
  onClick,
  badge,
  mode
}: {
  icon: ReactNode
  label: string
  active: boolean
  onClick: () => void
  badge?: number
  mode: NavMode
}) {
  const pill = (cls: string) =>
    !!badge && <span className={cx('min-w-4 rounded-full bg-accent px-1 text-[10px] font-semibold leading-4 text-accent-fg', cls)}>{badge}</span>
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={cx(
        'relative flex w-full rounded-lg text-[11px] transition-colors',
        mode === 'stack' && 'flex-col items-center gap-1 py-2',
        mode === 'row' && 'h-10 items-center gap-3 px-3 text-[13px]',
        mode === 'icon' && 'h-10 items-center justify-center',
        active ? 'bg-surface-2 text-fg' : 'text-muted hover:bg-surface-2/60 hover:text-fg'
      )}
    >
      {active && <span className={cx('absolute left-0 top-1/2 -translate-y-1/2 rounded-full bg-accent', mode === 'row' ? 'h-4 w-[3px]' : 'h-8 w-[3px]')} />}
      {icon}
      {mode !== 'icon' && <span className={cx('truncate', mode === 'stack' ? 'max-w-full px-0.5' : 'min-w-0 flex-1 text-left')}>{label}</span>}
      {mode === 'row' && pill('ml-auto')}
      {mode === 'stack' && pill('absolute right-2 top-1')}
      {mode === 'icon' && pill('absolute right-1 top-0.5')}
    </button>
  )
}

function Nav() {
  const { view, go, terms, openGuide, guide, approvals, look } = useStore()
  const { t, lang } = useI18n()
  const is = (p: View['page']) => view.page === p || (p === 'overview' && view.page === 'detail')
  // The user's choice wins; without one the Windows 11 look folds the navigation up when the window is narrow.
  const [pref, setPref] = useState<string | null>(() => localStorage.getItem('navCollapsed'))
  const [narrow, setNarrow] = useState(() => window.innerWidth < 1100)
  useEffect(() => {
    const on = () => setNarrow(window.innerWidth < 1100)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  const wide = look === 'windows11'
  const collapsed = pref ? pref === 'on' : wide && narrow
  const mode: NavMode = collapsed ? 'icon' : wide ? 'row' : 'stack'
  const toggle = () => {
    const next = collapsed ? 'off' : 'on'
    localStorage.setItem('navCollapsed', next)
    setPref(next)
  }
  return (
    <nav
      className={cx(
        'flex min-h-0 shrink-0 flex-col gap-1 overflow-y-auto overflow-x-hidden px-1.5 pb-3 transition-[width] duration-150',
        mode === 'icon' ? 'w-14' : mode === 'row' ? 'w-[208px]' : 'w-[96px]'
      )}
    >
      <NavItem mode={mode} icon={<Boxes className="size-5" />} label={t('nav.sandboxes')} active={is('overview')} onClick={() => go({ page: 'overview' })} />
      <NavItem
        mode={mode}
        icon={<SquareTerminal className="size-5" />}
        label={t('nav.terminals')}
        active={is('terminals')}
        onClick={() => go({ page: 'terminals' })}
        badge={terms.length}
      />
      <NavItem
        mode={mode}
        icon={<ShieldCheck className="size-5" />}
        label={t('nav.network')}
        active={is('network')}
        onClick={() => go({ page: 'network' })}
        badge={approvals.length}
      />
      <NavItem
        mode={mode}
        icon={<KeyRound className="size-5" />}
        label={t('nav.credentials')}
        active={is('credentials')}
        onClick={() => go({ page: 'credentials' })}
      />
      <NavItem mode={mode} icon={<Plug className="size-5" />} label={t('nav.mcp')} active={is('mcp')} onClick={() => go({ page: 'mcp' })} />
      <NavItem mode={mode} icon={<HardDrive className="size-5" />} label={t('nav.storage')} active={is('storage')} onClick={() => go({ page: 'storage' })} />
      <NavItem mode={mode} icon={<History className="size-5" />} label={t('nav.activity')} active={is('activity')} onClick={() => go({ page: 'activity' })} />
      <div className="flex-1" />
      <NavItem
        mode={mode}
        icon={<BookOpen className="size-5" />}
        label={t('nav.help')}
        active={false}
        onClick={() => api.openExternal(docsUrl(lang, docsSectionFor(view.page, view.page === 'detail' ? view.tab : undefined)))}
      />
      <NavItem
        mode={mode}
        icon={<Compass className="size-5" />}
        label={t('nav.guide')}
        active={guide.open && !guide.minimized}
        onClick={() => openGuide(guide.open ? guide.step : 0)}
      />
      <NavItem
        mode={mode}
        icon={collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
        label={collapsed ? t('nav.expand') : t('nav.collapse')}
        active={false}
        onClick={toggle}
      />
      <NavItem
        mode={mode}
        icon={<SettingsIcon className="size-5" />}
        label={t('nav.settings')}
        active={is('settings')}
        onClick={() => go({ page: 'settings' })}
      />
    </nav>
  )
}

function Toasts() {
  const { toasts, dismiss } = useStore()
  const { t } = useI18n()
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-96 flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className="pointer-events-auto flex gap-2.5 rounded-lg border border-line-strong bg-surface p-3 shadow-2xl anim-pop">
          {toast.tone === 'ok' ? (
            <CircleCheck className="size-4 shrink-0 text-ok" />
          ) : toast.tone === 'bad' ? (
            <CircleX className="size-4 shrink-0 text-bad" />
          ) : (
            <Info className="size-4 shrink-0 text-accent" />
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-medium">{toast.title}</div>
            {toast.body && <pre className="selectable mt-1 max-h-40 overflow-auto whitespace-pre-wrap font-mono text-[11.5px] text-muted">{toast.body}</pre>}
          </div>
          <button type="button" title={t('common.close')} className="self-start text-muted hover:text-fg" onClick={() => dismiss(toast.id)}>
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  )
}

/** Opens the status menu in the title bar, for the buttons of the info bars. */
const OPEN_STATUS = 'sbxm:open-status'

/**
 * Messages that matter on every page: an update that is out, or sbx that does not answer.
 * The overview shows the setup and health panels itself, so the two sbx bars only appear on other pages.
 * A closed update bar stays closed for that version.
 */
function InfoBars() {
  const { health, update, appUpdate, view, go } = useStore()
  const { t } = useI18n()
  const confirmInstall = useConfirmInstall()
  const { installing, installError, installUpdate } = useAppUpdateInstall()
  const [closed, setClosed] = useState<string[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem('closedBars') ?? '[]')
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
    } catch {
      return []
    }
  })
  const close = (id: string) => {
    const next = [...closed.slice(-19), id]
    setClosed(next)
    localStorage.setItem('closedBars', JSON.stringify(next))
  }
  const details = (
    <Button size="sm" onClick={() => window.dispatchEvent(new Event(OPEN_STATUS))}>
      {t('bar.details')}
    </Button>
  )
  const bars: ReactNode[] = []
  const overview = view.page === 'overview'
  if (!overview && health?.kind === 'missing')
    bars.push(
      <InfoBar
        key="missing"
        tone="warn"
        title={t('bar.sbxMissing')}
        actions={
          <Button size="sm" onClick={() => go({ page: 'overview' })}>
            {t('bar.setup')}
          </Button>
        }
      >
        {t('bar.sbxMissingHint')}
      </InfoBar>
    )
  else if (!overview && (health?.kind === 'daemon-down' || health?.kind === 'error'))
    bars.push(
      <InfoBar key="health" tone="bad" title={health.kind === 'daemon-down' ? t('healthBanner.daemonDown') : t('healthBanner.error')} actions={details}>
        {health.detail}
      </InfoBar>
    )
  const appId = `app:${appUpdate?.latest}`
  if (appUpdate?.state === 'available' && !closed.includes(appId))
    bars.push(
      <InfoBar
        key="app"
        tone="info"
        title={t('bar.appUpdate')}
        onClose={() => close(appId)}
        actions={
          <>
            {installing ? (
              <span className="text-[12px] text-muted" role="status">
                {installing.phase === 'install' ? t('status.appInstalling') : t('status.appDownloading', { percent: installing.percent })}
              </span>
            ) : appUpdate.canInstall ? (
              <Button size="sm" variant="primary" icon={<Download className="size-3.5" />} onClick={() => void installUpdate()}>
                {t('status.appInstall')}
              </Button>
            ) : (
              appUpdate.url && (
                <Button size="sm" variant="primary" icon={<Download className="size-3.5" />} onClick={() => api.openExternal(appUpdate.url ?? '')}>
                  {t('status.appDownload')}
                </Button>
              )
            )}
            {details}
          </>
        }
      >
        {t('status.appAvailable', { latest: appUpdate.latest ?? '?', current: appUpdate.current })}
        {installError && <span className="ml-2 text-bad">{installError}</span>}
      </InfoBar>
    )
  const sbxId = `sbx:${update?.latest}`
  if (update?.state === 'available' && !closed.includes(sbxId))
    bars.push(
      <InfoBar
        key="sbx"
        tone="info"
        title={t('bar.sbxUpdate')}
        onClose={() => close(sbxId)}
        actions={
          <>
            {update.managed && (
              <Button size="sm" variant="primary" icon={<Download className="size-3.5" />} onClick={() => confirmInstall('update-sbx')}>
                {t('status.update')}
              </Button>
            )}
            {details}
          </>
        }
      >
        {t('status.available', { latest: update.latest ?? '?', current: update.current ?? '?' })}
      </InfoBar>
    )
  if (bars.length === 0) return null
  return <div className="flex shrink-0 flex-col gap-2 px-4 pt-3">{bars}</div>
}

function Main() {
  const { view } = useStore()
  return (
    <div className="flex h-full flex-col">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Nav />
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-tl-xl border-l border-t border-line bg-surface/40">
          <InfoBars />
          <div className="relative min-h-0 flex-1">
            <Terminals visible={view.page === 'terminals'} />
            {view.page === 'overview' && <Overview />}
            {view.page === 'detail' && <Detail key={view.name} name={view.name} tab={view.tab} />}
            {view.page === 'network' && <NetworkPage />}
            {view.page === 'activity' && <ActivityPage />}
            {view.page === 'credentials' && <CredentialsPage />}
            {view.page === 'mcp' && <McpPage />}
            {view.page === 'storage' && <StoragePage />}
            {view.page === 'settings' && <SettingsPage />}
          </div>
        </main>
      </div>
      <Guide />
      <Palette />
      <Toasts />
      <DesktopProgressCard />
    </div>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <I18nProvider>
        <StoreProvider>
          <DialogsProvider>
            <Main />
          </DialogsProvider>
        </StoreProvider>
      </I18nProvider>
    </ErrorBoundary>
  )
}
