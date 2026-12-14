import { docsUrl, REPO_URL } from '@shared/docs'
import { localeOf } from '@shared/i18n'
import type { AppUpdateProgress } from '@shared/types'
import { AppWindow, Boxes, ChevronDown, Cpu, Download, LogOut, Power, RefreshCw, Stethoscope, UserRound } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Rich, useI18n } from '../i18n'
import { useProtected } from '../protect'
import { useStore } from '../store'
import { api } from '../util'
import { useDialogs } from './dialogs'
import { HypervisorAction, hypervisorProblem, useConfirmInstall } from './Setup'
import { cx } from './ui'

type Tone = 'ok' | 'warn' | 'bad' | 'accent'
const dot: Record<Tone, string> = { ok: 'bg-ok', warn: 'bg-warn', bad: 'bg-bad', accent: 'bg-accent' }

type Section = 'engine' | 'account' | 'updates' | 'hypervisor'

function Row({ icon, title, tone, children, focused }: { icon: ReactNode; title: string; tone: Tone; children: ReactNode; focused?: boolean }) {
  return (
    <div className={cx('flex gap-3 px-4 py-3 transition-colors', focused && 'bg-accent/10')}>
      <div className="mt-0.5 text-muted">{icon}</div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-[12.5px] font-medium">
          <span className={cx('size-1.5 rounded-full', dot[tone])} />
          {title}
        </div>
        <div className="mt-1 space-y-2 text-[12px] text-muted">{children}</div>
      </div>
    </div>
  )
}

const small = 'no-drag rounded-md border border-line px-2.5 py-1 text-[12px] font-medium text-fg hover:bg-surface-2'

const chipText: Record<Tone, string> = { ok: 'text-fg', bad: 'text-bad', warn: 'text-warn', accent: 'text-accent' }

/** One clickable chip of the status bar. The chevron and the hover state show that it opens something. */
function Chip({
  icon,
  tone,
  active,
  title,
  onClick,
  children
}: {
  icon: ReactNode
  tone: Tone
  active: boolean
  title: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={active}
      title={title}
      onClick={onClick}
      className={cx(
        'flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 text-[12px] transition-colors hover:border-line-strong hover:bg-surface-3',
        active && 'border-line-strong bg-surface-3'
      )}
    >
      <span className={cx('size-2 shrink-0 rounded-full', dot[tone], tone !== 'ok' && 'animate-pulse')} />
      <span className="text-muted">{icon}</span>
      <span className={cx('font-medium', chipText[tone])}>{children}</span>
      <ChevronDown className={cx('size-3 text-muted transition-transform', active && 'rotate-180')} />
    </button>
  )
}

/** Installs the app update from inside the app (download, check, install, restart); shared by the menu and the update bar. */
export function useAppUpdateInstall() {
  const { t } = useI18n()
  // Progress while it downloads, an error if it failed.
  const [installing, setInstalling] = useState<AppUpdateProgress | null>(null)
  const [installError, setInstallError] = useState('')
  useEffect(() => api.onAppUpdateProgress(setInstalling), [])
  const installUpdate = async () => {
    setInstallError('')
    setInstalling({ phase: 'download', percent: 0 })
    const r = await api.appUpdateInstall()
    if (!r.ok) {
      setInstalling(null)
      setInstallError(r.error ?? t('status.unknown'))
    }
  }
  return { installing, installError, installUpdate }
}

/** Status chips in the title bar (sbx, account, updates, on Windows the hypervisor); a click opens details and actions. */
export function StatusMenu() {
  const { health, setup, setupChecking, checkSetup, update, updateChecking, checkUpdate, appUpdate, openTerminal, act, refresh, repairSocket, sandboxes } =
    useStore()
  const { t, lang } = useI18n()
  const dialogs = useDialogs()
  const confirmInstall = useConfirmInstall()
  const { has } = useProtected()
  const [open, setOpen] = useState(false)
  const [focus, setFocus] = useState<Section | null>(null)
  const [diagBusy, setDiagBusy] = useState(false)
  const { installing, installError, installUpdate } = useAppUpdateInstall()
  const box = useRef<HTMLDivElement>(null)
  // The info bars at the top of the content open this menu.
  useEffect(() => {
    const on = () => {
      setFocus(null)
      setOpen(true)
    }
    window.addEventListener('sbxm:open-status', on)
    return () => window.removeEventListener('sbxm:open-status', on)
  }, [])

  useEffect(() => {
    if (!open) return
    const down = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false)
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('mousedown', down)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('mousedown', down)
      window.removeEventListener('keydown', key)
    }
  }, [open])

  const signOut = () => {
    setOpen(false)
    // sbx stops every running local sandbox before it signs out: say which ones.
    const running = sandboxes.filter((s) => s.status === 'running')
    dialogs.open({
      kind: 'confirm',
      title: t('status.signOutTitle'),
      confirmLabel: t('status.signOut'),
      danger: running.length > 0,
      body: (
        <div className="space-y-2 text-[13px]">
          <Rich text={t('status.signOutBody')} />
          {running.length > 0 ? (
            <>
              <div className="text-muted">{t('status.signOutRunning', { count: running.length })}</div>
              <ul className="list-disc pl-5">
                {running.map((s) => (
                  <li key={s.name}>
                    <span className="font-mono">{s.name}</span>
                    {has(s.name) && <span className="text-warn"> · {t('protect.badge')}</span>}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="text-muted">{t('status.signOutNone')}</div>
          )}
        </div>
      ),
      onConfirm: async () => {
        setOpen(false)
        const r = await act('logout', t('status.signOut'), () => api.logout(), t('status.signedOutDone'))
        if (r.ok) {
          void refresh(false)
          void checkSetup()
        }
      }
    })
  }

  if (!health) return null
  const auth = setup?.sbxFound ? setup.checks.find((c) => c.id === 'authentication') : undefined
  const signedIn = auth ? auth.status === 'pass' : undefined
  const engineTone: Tone = health.kind === 'ok' ? 'ok' : 'bad'
  const engineText =
    health.kind === 'ok'
      ? t('status.ready')
      : health.kind === 'missing'
        ? t('health.missing')
        : health.kind === 'daemon-down'
          ? t('health.daemonDown')
          : t('health.error')

  const updateAvailable = update?.state === 'available' || appUpdate?.state === 'available'
  const hv = hypervisorProblem(setup?.hypervisor)
  const toggle = (s: Section) => {
    if (open && focus === s) setOpen(false)
    else {
      setFocus(s)
      setOpen(true)
    }
  }
  const version = update?.current ?? (health.kind === 'ok' ? health.version.replace(/^v/, '') : '')
  // Today: just the time; otherwise the day as well, so an old check does not look fresh.
  const checkedAt = update ? new Date(update.checkedAt) : null
  const time = checkedAt
    ? checkedAt.toDateString() === new Date().toDateString()
      ? checkedAt.toLocaleTimeString(localeOf(lang), { hour: '2-digit', minute: '2-digit' })
      : checkedAt.toLocaleString(localeOf(lang), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : ''
  const busy = setupChecking || updateChecking

  return (
    <div ref={box} className="no-drag relative">
      <div className="flex items-center gap-1.5">
        {hv && (
          <Chip
            icon={<Cpu className="size-3.5" />}
            tone="warn"
            active={open && focus === 'hypervisor'}
            title={t('status.chip.hint')}
            onClick={() => toggle('hypervisor')}
          >
            {t('status.chip.hypervisor')}
          </Chip>
        )}
        <Chip
          icon={<Boxes className="size-3.5" />}
          tone={engineTone}
          active={open && focus === 'engine'}
          title={t('status.chip.hint')}
          onClick={() => toggle('engine')}
        >
          {health.kind === 'ok' ? (
            <>
              {engineText}
              {version && <span className="ml-1.5 font-mono text-[11px] font-normal text-muted">sbx {version}</span>}
            </>
          ) : (
            engineText
          )}
        </Chip>
        <Chip
          icon={<UserRound className="size-3.5" />}
          tone={signedIn === false ? 'warn' : signedIn ? 'ok' : 'accent'}
          active={open && focus === 'account'}
          title={t('status.chip.hint')}
          onClick={() => toggle('account')}
        >
          {signedIn === false ? t('status.signedOut') : signedIn ? t('status.chip.signedIn') : t('status.chip.account')}
        </Chip>
        <Chip
          icon={<Download className="size-3.5" />}
          tone={updateAvailable ? 'accent' : update?.state === 'current' ? 'ok' : 'warn'}
          active={open && focus === 'updates'}
          title={t('status.chip.hint')}
          onClick={() => toggle('updates')}
        >
          {updateAvailable ? t('status.updateAvailable') : update?.state === 'current' ? t('status.chip.upToDate') : t('status.chip.updates')}
        </Chip>
      </div>
      {open && (
        <div
          role="dialog"
          aria-label={t('status.menuLabel')}
          className="absolute right-0 top-9 z-50 w-[360px] overflow-hidden rounded-xl border border-line-strong bg-surface shadow-2xl anim-pop"
        >
          <div className="border-b border-line bg-surface-2/60 px-4 py-2.5">
            <div className="text-[13px] font-semibold">{t('status.menuTitle')}</div>
            <div className="mt-0.5 text-[11.5px] text-muted">{t('status.menuIntro')}</div>
          </div>
          {setup?.hypervisor && setup.hypervisor !== 'unknown' && (
            <>
              <Row icon={<Cpu className="size-4" />} title={t('status.hypervisor')} tone={hv ? 'warn' : 'ok'} focused={focus === 'hypervisor'}>
                {hv === 'bios' ? (
                  <p>
                    <Rich text={t('setup.hvBiosHint')} />
                  </p>
                ) : hv === 'off' ? (
                  <>
                    <p>{localStorage.getItem('hvPending') === '1' ? t('setup.hvPending') : t('setup.hvOffHint')}</p>
                    <HypervisorAction onLeave={() => setOpen(false)} />
                  </>
                ) : (
                  <p>{t('status.hypervisorOk')}</p>
                )}
              </Row>
              <div className="border-t border-line" />
            </>
          )}
          <Row
            icon={<UserRound className="size-4" />}
            title={t('status.account')}
            tone={signedIn === false ? 'warn' : signedIn ? 'ok' : 'accent'}
            focused={focus === 'account'}
          >
            {signedIn === undefined ? (
              <p>{health.kind === 'ok' ? t('status.checking') : '–'}</p>
            ) : signedIn ? (
              <>
                <p>{t('status.signedInText')}</p>
                <button type="button" className={cx(small, 'inline-flex items-center gap-1.5')} onClick={signOut}>
                  <LogOut className="size-3.5" />
                  {t('status.signOut')}
                </button>
              </>
            ) : (
              <>
                <p>{t('status.signedOutText')}</p>
                <button type="button" className={small} onClick={() => void openTerminal('', 'login').then(() => setOpen(false))}>
                  {t('status.signIn')}
                </button>
              </>
            )}
          </Row>
          <div className="border-t border-line" />
          <Row icon={<Boxes className="size-4" />} title={t('status.engine')} tone={engineTone} focused={focus === 'engine'}>
            <p>{health.kind === 'ok' ? t('status.engineRunning', { version: version || '?' }) : (health.detail ?? engineText)}</p>
            {health.kind !== 'missing' && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={diagBusy}
                  className={cx(small, 'inline-flex items-center gap-1.5 disabled:opacity-60')}
                  onClick={async () => {
                    setDiagBusy(true)
                    const r = await api.diagnose()
                    setDiagBusy(false)
                    setOpen(false)
                    dialogs.open({ kind: 'output', title: 'sbx diagnose', result: r })
                  }}
                >
                  <Stethoscope className="size-3.5" />
                  {t('status.diagnose')}
                </button>
                {health.kind === 'ok' && (
                  <button
                    type="button"
                    className={cx(small, 'inline-flex items-center gap-1.5')}
                    onClick={() => {
                      setOpen(false)
                      dialogs.open({
                        kind: 'confirm',
                        title: t('status.restartTitle'),
                        confirmLabel: t('status.restart'),
                        body: <div className="text-[13px]">{t('status.restartBody')}</div>,
                        onConfirm: async () => {
                          const r = await act('daemon', t('status.restart'), () => api.daemonRestart(), t('status.restarted'))
                          if (r.ok) void refresh(false)
                        }
                      })
                    }}
                  >
                    <Power className="size-3.5" />
                    {t('status.restart')}
                  </button>
                )}
              </div>
            )}
            {health.kind === 'daemon-down' && health.stuckSocket && (
              <button type="button" className={small} onClick={() => void repairSocket()}>
                {t('repair.button')}
              </button>
            )}
            {health.kind === 'daemon-down' && !health.stuckSocket && (
              <button type="button" className={small} onClick={() => void act('daemon', t('status.daemonStart'), () => api.daemonStart())}>
                {t('status.daemonStart')}
              </button>
            )}
            {health.kind === 'missing' && setup?.installer && (
              <button type="button" className={small} onClick={() => confirmInstall('install-sbx', () => setOpen(false))}>
                {t('status.install')}
              </button>
            )}
          </Row>
          <div className="border-t border-line" />
          <Row
            icon={<Download className="size-4" />}
            title={t('status.updates')}
            tone={update?.state === 'available' ? 'accent' : update?.state === 'current' ? 'ok' : 'warn'}
            focused={focus === 'updates'}
          >
            {!update ? (
              <p>{updateChecking ? t('status.checking') : t('status.notChecked')}</p>
            ) : update.state === 'available' ? (
              <>
                <p>{t('status.available', { latest: update.latest ?? '?', current: update.current ?? '?' })}</p>
                <p>{update.managed ? t('status.updateHint') : t('status.unmanaged')}</p>
                <div className="flex gap-2">
                  {update.managed && (
                    <button
                      type="button"
                      className={cx(small, 'border-accent bg-accent text-accent-fg hover:bg-accent/90')}
                      onClick={() => confirmInstall('update-sbx', () => setOpen(false))}
                    >
                      {t('status.update')}
                    </button>
                  )}
                  <button type="button" className={small} onClick={() => api.openExternal('https://docs.docker.com/ai/sandboxes/release-notes/')}>
                    {t('status.releaseNotes')}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p>{update.state === 'current' ? t('status.upToDate') : update.state === 'unmanaged' ? t('status.unmanaged') : t('status.unknown')}</p>
                <button type="button" className={small} onClick={() => api.openExternal('https://docs.docker.com/ai/sandboxes/release-notes/')}>
                  {t('status.releaseNotes')}
                </button>
              </>
            )}
          </Row>
          {appUpdate && appUpdate.state !== 'off' && (
            <>
              <div className="border-t border-line" />
              <Row
                icon={<AppWindow className="size-4" />}
                title={t('app.name')}
                tone={appUpdate.state === 'available' ? 'accent' : appUpdate.state === 'current' ? 'ok' : 'warn'}
              >
                {appUpdate.state === 'available' ? (
                  <>
                    <p>{t('status.appAvailable', { latest: appUpdate.latest ?? '?', current: appUpdate.current })}</p>
                    {appUpdate.canInstall ? (
                      installing ? (
                        <div className="space-y-1.5" role="status">
                          <p>{installing.phase === 'install' ? t('status.appInstalling') : t('status.appDownloading', { percent: installing.percent })}</p>
                          <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                            <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${installing.percent}%` }} />
                          </div>
                        </div>
                      ) : (
                        <>
                          <p>{t('status.appInstallHint')}</p>
                          {installError && <p className="text-bad">{installError}</p>}
                          <div className="flex gap-2">
                            <button
                              type="button"
                              className={cx(small, 'border-accent bg-accent text-accent-fg hover:bg-accent/90')}
                              onClick={() => void installUpdate()}
                            >
                              {t('status.appInstall')}
                            </button>
                            {appUpdate.url && (
                              <button type="button" className={small} onClick={() => api.openExternal(appUpdate.url ?? '')}>
                                {t('status.appWhatsNew')}
                              </button>
                            )}
                          </div>
                        </>
                      )
                    ) : (
                      <>
                        <p>{t('status.appManual')}</p>
                        {appUpdate.url && (
                          <button
                            type="button"
                            className={cx(small, 'border-accent bg-accent text-accent-fg hover:bg-accent/90')}
                            onClick={() => api.openExternal(appUpdate.url ?? '')}
                          >
                            {t('status.appDownload')}
                          </button>
                        )}
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <p>{appUpdate.state === 'current' ? t('status.appCurrent', { current: appUpdate.current }) : t('status.unknown')}</p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={small} onClick={() => api.openExternal(docsUrl(lang))}>
                        {t('status.appGuide')}
                      </button>
                      <button type="button" className={small} onClick={() => api.openExternal(`${REPO_URL}/releases`)}>
                        {t('status.appChanges')}
                      </button>
                      <button type="button" className={small} onClick={() => api.openExternal(`${REPO_URL}/issues`)}>
                        {t('status.appIssue')}
                      </button>
                    </div>
                  </>
                )}
              </Row>
            </>
          )}
          <div className="flex items-center justify-between border-t border-line bg-surface-2/60 px-4 py-2 text-[11.5px] text-muted">
            <span>{time ? t('status.checked', { time }) : ''}</span>
            <button
              type="button"
              disabled={busy}
              className="flex items-center gap-1.5 rounded px-1.5 py-0.5 text-fg hover:bg-surface-2 disabled:opacity-60"
              onClick={() => {
                void refresh(false)
                void checkSetup()
                void checkUpdate()
              }}
            >
              <RefreshCw className={cx('size-3.5', busy && 'animate-spin')} />
              {t('status.recheck')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
