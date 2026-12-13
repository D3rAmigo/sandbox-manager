import { docsSectionFor, docsUrl } from '@shared/docs'
import {
  BookOpen,
  Boxes,
  CircleCheck,
  CircleX,
  Compass,
  HardDrive,
  History,
  Info,
  KeyRound,
  Plug,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  SquareTerminal,
  X
} from 'lucide-react'
import type { ReactNode } from 'react'
import { ActivityPage } from './components/Activity'
import { CredentialsPage } from './components/Credentials'
import { Detail } from './components/Detail'
import { DialogsProvider } from './components/dialogs'
import { Guide } from './components/Guide'
import { McpPage } from './components/Mcp'
import { NetworkPage } from './components/Network'
import { Overview } from './components/Overview'
import { Palette } from './components/Palette'
import { SettingsPage } from './components/Settings'
import { StatusMenu } from './components/StatusMenu'
import { StoragePage } from './components/Storage'
import { Terminals } from './components/Terminals'
import { cx } from './components/ui'
import { I18nProvider, useI18n } from './i18n'
import { StoreProvider, useStore, type View } from './store'
import { api } from './util'

/** macOS draws its window buttons at the left of the title bar, Windows and Linux at the right. */
const isMac = api.platform === 'darwin'

function TitleBar() {
  const { t } = useI18n()
  const { setPaletteOpen } = useStore()
  return (
    <div className={cx('drag flex h-10 shrink-0 items-center gap-2.5', isMac ? 'pr-3.5 pl-[84px]' : 'pr-[150px] pl-3.5')}>
      <div className="flex size-5 items-center justify-center rounded-md bg-gradient-to-br from-[#4cc2ff] to-[#0067c0]">
        <Boxes className="size-3 text-white" />
      </div>
      <span className="shrink-0 text-[12.5px] font-medium">{t('app.name')}</span>
      <div className="min-w-6 flex-1" />
      <button
        id="sbxm-search"
        type="button"
        onClick={() => setPaletteOpen(true)}
        className="no-drag flex h-7 w-full min-w-56 max-w-[560px] flex-[3] items-center gap-2 rounded-md border border-line bg-surface-2/60 px-2.5 text-[12px] text-muted hover:border-line-strong hover:text-fg"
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

function NavItem({ icon, label, active, onClick, badge }: { icon: ReactNode; label: string; active: boolean; onClick: () => void; badge?: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-current={active ? 'page' : undefined}
      className={cx(
        'relative flex w-full flex-col items-center gap-1 rounded-lg py-2 text-[11px] transition-colors',
        active ? 'bg-surface-2 text-fg' : 'text-muted hover:bg-surface-2/60 hover:text-fg'
      )}
    >
      {active && <span className="absolute left-0 top-1/2 h-8 w-[3px] -translate-y-1/2 rounded-full bg-accent" />}
      {icon}
      <span className="max-w-full truncate px-0.5">{label}</span>
      {!!badge && (
        <span className="absolute right-2 top-1 min-w-4 rounded-full bg-accent px-1 text-[10px] font-semibold leading-4 text-accent-fg">{badge}</span>
      )}
    </button>
  )
}

function Nav() {
  const { view, go, terms, openGuide, guide, approvals } = useStore()
  const { t, lang } = useI18n()
  const is = (p: View['page']) => view.page === p || (p === 'overview' && view.page === 'detail')
  return (
    <nav className="flex w-[96px] shrink-0 flex-col gap-1 px-1.5 pb-3">
      <NavItem icon={<Boxes className="size-5" />} label={t('nav.sandboxes')} active={is('overview')} onClick={() => go({ page: 'overview' })} />
      <NavItem
        icon={<SquareTerminal className="size-5" />}
        label={t('nav.terminals')}
        active={is('terminals')}
        onClick={() => go({ page: 'terminals' })}
        badge={terms.length}
      />
      <NavItem
        icon={<ShieldCheck className="size-5" />}
        label={t('nav.network')}
        active={is('network')}
        onClick={() => go({ page: 'network' })}
        badge={approvals.length}
      />
      <NavItem icon={<KeyRound className="size-5" />} label={t('nav.credentials')} active={is('credentials')} onClick={() => go({ page: 'credentials' })} />
      <NavItem icon={<Plug className="size-5" />} label={t('nav.mcp')} active={is('mcp')} onClick={() => go({ page: 'mcp' })} />
      <NavItem icon={<HardDrive className="size-5" />} label={t('nav.storage')} active={is('storage')} onClick={() => go({ page: 'storage' })} />
      <NavItem icon={<History className="size-5" />} label={t('nav.activity')} active={is('activity')} onClick={() => go({ page: 'activity' })} />
      <div className="flex-1" />
      <NavItem
        icon={<BookOpen className="size-5" />}
        label={t('nav.help')}
        active={false}
        onClick={() => api.openExternal(docsUrl(lang, docsSectionFor(view.page, view.page === 'detail' ? view.tab : undefined)))}
      />
      <NavItem
        icon={<Compass className="size-5" />}
        label={t('nav.guide')}
        active={guide.open && !guide.minimized}
        onClick={() => openGuide(guide.open ? guide.step : 0)}
      />
      <NavItem icon={<SettingsIcon className="size-5" />} label={t('nav.settings')} active={is('settings')} onClick={() => go({ page: 'settings' })} />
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

function Main() {
  const { view } = useStore()
  return (
    <div className="flex h-full flex-col">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Nav />
        <main className="min-w-0 flex-1 overflow-hidden rounded-tl-xl border-l border-t border-line bg-surface/40">
          <Terminals visible={view.page === 'terminals'} />
          {view.page === 'overview' && <Overview />}
          {view.page === 'detail' && <Detail key={view.name} name={view.name} tab={view.tab} />}
          {view.page === 'network' && <NetworkPage />}
          {view.page === 'activity' && <ActivityPage />}
          {view.page === 'credentials' && <CredentialsPage />}
          {view.page === 'mcp' && <McpPage />}
          {view.page === 'storage' && <StoragePage />}
          {view.page === 'settings' && <SettingsPage />}
        </main>
      </div>
      <Guide />
      <Palette />
      <Toasts />
    </div>
  )
}

export default function App() {
  return (
    <I18nProvider>
      <StoreProvider>
        <DialogsProvider>
          <Main />
        </DialogsProvider>
      </StoreProvider>
    </I18nProvider>
  )
}
