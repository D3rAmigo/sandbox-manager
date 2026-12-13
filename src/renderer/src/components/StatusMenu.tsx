import type { AppUpdateProgress } from '@shared/types'
import { AppWindow, Boxes, Download, RefreshCw, UserRound } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n'
import { useStore } from '../store'
import { api } from '../util'
import { cx } from './ui'

type Tone = 'ok' | 'warn' | 'bad' | 'accent'
const dot: Record<Tone, string> = { ok: 'bg-ok', warn: 'bg-warn', bad: 'bg-bad', accent: 'bg-accent' }

function Row({ icon, title, tone, children }: { icon: ReactNode; title: string; tone: Tone; children: ReactNode }) {
  return (
    <div className="flex gap-3 px-4 py-3">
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

/** One status pill in the title bar; a click shows account, sbx and update details. */
export function StatusMenu() {
  const { health, setup, setupChecking, checkSetup, update, updateChecking, checkUpdate, appUpdate, openTerminal, act, refresh, repairSocket } = useStore()
  const { t, lang } = useI18n()
  const [open, setOpen] = useState(false)
  // App update the user started: progress while it downloads, an error if it failed.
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
  const box = useRef<HTMLDivElement>(null)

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

  // The pill names the most pressing thing; details are in the panel.
  let tone: Tone = engineTone
  let label = engineText
  if (health.kind === 'ok' && signedIn === false) {
    tone = 'warn'
    label = t('status.signedOut')
  } else if (health.kind === 'ok' && (update?.state === 'available' || appUpdate?.state === 'available')) {
    tone = 'accent'
    label = t('status.updateAvailable')
  }
  const version = update?.current ?? (health.kind === 'ok' ? health.version.replace(/^v/, '') : '')
  const time = update ? new Date(update.checkedAt).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' }) : ''
  const busy = setupChecking || updateChecking

  return (
    <div ref={box} className="no-drag relative">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t('status.menuLabel')}
        onClick={() => setOpen((o) => !o)}
        className={cx(
          'flex h-7 items-center gap-2 rounded-full border border-line bg-surface px-3 text-[11.5px] transition-colors hover:bg-surface-2',
          open && 'bg-surface-2'
        )}
      >
        <span className={cx('size-2 rounded-full', dot[tone], tone !== 'ok' && 'animate-pulse')} />
        <span className={cx('font-medium', tone === 'ok' ? 'text-fg' : tone === 'bad' ? 'text-bad' : tone === 'warn' ? 'text-warn' : 'text-accent')}>
          {label}
        </span>
        {version && <span className="font-mono text-[11px] text-muted">sbx {version}</span>}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={t('status.menuLabel')}
          className="absolute right-0 top-9 z-50 w-[340px] overflow-hidden rounded-xl border border-line-strong bg-surface shadow-2xl anim-pop"
        >
          <Row icon={<UserRound className="size-4" />} title={t('status.account')} tone={signedIn === false ? 'warn' : signedIn ? 'ok' : 'accent'}>
            {signedIn === undefined ? (
              <p>{health.kind === 'ok' ? t('status.checking') : '–'}</p>
            ) : signedIn ? (
              <p>{t('status.signedInText')}</p>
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
          <Row icon={<Boxes className="size-4" />} title={t('status.engine')} tone={engineTone}>
            <p>{health.kind === 'ok' ? t('status.engineRunning', { version: version || '?' }) : (health.detail ?? engineText)}</p>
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
              <button type="button" className={small} onClick={() => void openTerminal('', 'install-sbx').then(() => setOpen(false))}>
                {t('status.install')}
              </button>
            )}
          </Row>
          <div className="border-t border-line" />
          <Row
            icon={<Download className="size-4" />}
            title={t('status.updates')}
            tone={update?.state === 'available' ? 'accent' : update?.state === 'current' ? 'ok' : 'warn'}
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
                      className={cx(small, 'border-accent bg-accent text-white hover:bg-accent/90')}
                      onClick={() => void openTerminal('', 'update-sbx').then(() => setOpen(false))}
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
              <p>{update.state === 'current' ? t('status.upToDate') : update.state === 'unmanaged' ? t('status.unmanaged') : t('status.unknown')}</p>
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
                              className={cx(small, 'border-accent bg-accent text-white hover:bg-accent/90')}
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
                            className={cx(small, 'border-accent bg-accent text-white hover:bg-accent/90')}
                            onClick={() => api.openExternal(appUpdate.url ?? '')}
                          >
                            {t('status.appDownload')}
                          </button>
                        )}
                      </>
                    )}
                  </>
                ) : (
                  <p>{appUpdate.state === 'current' ? t('status.appCurrent', { current: appUpdate.current }) : t('status.unknown')}</p>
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
