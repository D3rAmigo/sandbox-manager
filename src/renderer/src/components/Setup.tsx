import { checkState } from '@shared/setup'
import type { PolicyMode, SetupCheck } from '@shared/types'
import { BookOpen, ChevronRight, CircleX, Compass, Download, LogIn, RefreshCw, ShieldCheck, TriangleAlert } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Rich, useI18n } from '../i18n'
import { useStore } from '../store'
import { api } from '../util'
import { LinuxInstallHelp } from './LinuxHelp'
import { Button, Card, cx, inputCls, Spinner } from './ui'

export const SBX_DOCS = 'https://docs.docker.com/ai/sandboxes/'
export const SBX_RELEASES = 'https://github.com/docker/sbx-releases/releases/latest'

/** What `sbx diagnose` says about installation, sign-in and the global policy. */
export function useSetupStatus() {
  const { setup } = useStore()
  const auth = setup?.checks.find((c) => c.id === 'authentication')
  const policy = setup?.checks.find((c) => c.id === 'global-network-policy')
  const sbxFound = !!setup?.sbxFound
  return {
    known: !!setup,
    sbxFound,
    installer: !!setup?.installer,
    authOk: sbxFound && checkState(auth) === 'ok',
    authUnverified: sbxFound && checkState(auth) === 'unverified',
    authHint: auth?.hint,
    policyOk: sbxFound && checkState(policy) === 'ok',
    policyUnverified: sbxFound && checkState(policy) === 'unverified',
    policyMode: policy?.message.replace(/^initialized\s*/, '').replace(/[()]/g, '') ?? '',
    others: (setup?.checks ?? []).filter(
      (c) => c.id !== 'authentication' && c.id !== 'global-network-policy' && c.id !== 'daemon' && (c.status === 'fail' || c.status === 'warn')
    ),
    error: setup?.error
  }
}

export function RecheckButton() {
  const { setupChecking, checkSetup, refresh } = useStore()
  const { t } = useI18n()
  return (
    <Button
      size="sm"
      variant="subtle"
      icon={<RefreshCw className={cx('size-3.5', setupChecking && 'animate-spin')} />}
      onClick={() => {
        void refresh(false)
        void checkSetup()
      }}
    >
      {t('common.recheck')}
    </Button>
  )
}

/** "Instructions" and "Install now" (winget or Homebrew in a terminal tab). onLeave runs before the terminal page opens. */
export function InstallActions({ onLeave }: { onLeave?: () => void }) {
  const { openTerminal } = useStore()
  const { t } = useI18n()
  const { installer } = useSetupStatus()
  return (
    <>
      <Button size="sm" variant="subtle" icon={<BookOpen className="size-3.5" />} onClick={() => api.openExternal(SBX_DOCS)}>
        {t('setup.docs')}
      </Button>
      {api.platform === 'linux' && (
        <Button size="sm" variant="subtle" icon={<Download className="size-3.5" />} onClick={() => api.openExternal(SBX_RELEASES)}>
          {t('setup.releases')}
        </Button>
      )}
      {/* Linux has no install the app runs for you (it needs sudo and Docker's setup script). */}
      {api.platform !== 'linux' && (
        <Button
          size="sm"
          variant="primary"
          disabled={!installer}
          icon={<Download className="size-3.5" />}
          onClick={() => {
            onLeave?.()
            void openTerminal('', 'install-sbx')
          }}
        >
          {t('setup.install')}
        </Button>
      )}
    </>
  )
}

export function LoginAction({ onLeave }: { onLeave?: () => void }) {
  const { openTerminal } = useStore()
  const { t } = useI18n()
  return (
    <Button
      size="sm"
      variant="primary"
      icon={<LogIn className="size-3.5" />}
      onClick={() => {
        onLeave?.()
        void openTerminal('', 'login')
      }}
    >
      {t('setup.login')}
    </Button>
  )
}

/** Runs `sbx policy init <mode>`; the main process refuses when a policy already exists. */
export function usePolicyInit() {
  const { act, checkSetup } = useStore()
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const run = async (mode: PolicyMode): Promise<boolean> => {
    setBusy(true)
    const r = await act('policy-init', t('setup.policyLabel', { mode }), () => api.policyInit(mode), t('setup.policyDone', { mode }))
    setBusy(false)
    void checkSetup()
    return r.ok
  }
  return { busy, run }
}

/** One open item of the checklist. Finished items are not listed at all. */
function Step({ done, title, children, action }: { done: boolean; title: string; children?: ReactNode; action?: ReactNode }) {
  if (done) return null
  return (
    <div className="flex items-start gap-3 border-t border-line px-4 py-3 first:border-t-0">
      <CircleX className="mt-0.5 size-4 shrink-0 text-bad" />
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] font-medium">{title}</div>
        {children && <div className="mt-1 text-[12.5px] text-muted">{children}</div>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  )
}

/**
 * Checklist at the top of the overview: Docker Sandboxes installed, signed in to Docker,
 * global network policy set. Hidden when everything is fine.
 */
export function SetupPanel() {
  const { setupChecking, openGuide } = useStore()
  const { t } = useI18n()
  const st = useSetupStatus()
  const [mode, setMode] = useState<PolicyMode>('balanced')
  const [open, setOpen] = useState(() => localStorage.getItem('setupOpen') !== 'off')
  const policyInit = usePolicyInit()
  if (!st.known) return null
  const allGood = st.sbxFound && st.authOk && st.policyOk && st.others.length === 0 && !st.error
  if (allGood) return null

  return (
    <Card className="mb-4 overflow-hidden anim-fade">
      <div className="flex items-center gap-2 border-b border-line bg-surface-2/60 px-4 py-2.5">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => {
            localStorage.setItem('setupOpen', open ? 'off' : 'on')
            setOpen(!open)
          }}
          className="flex min-w-0 flex-1 items-center gap-2 rounded text-left hover:text-accent"
        >
          <ChevronRight className={`size-4 shrink-0 text-muted transition-transform ${open ? 'rotate-90' : ''}`} />
          <TriangleAlert className="size-4 shrink-0 text-warn" />
          <span className="text-[14px] font-semibold">{t('setup.title')}</span>
        </button>
        {setupChecking && <Spinner />}
        <Button size="sm" variant="subtle" icon={<Compass className="size-3.5" />} onClick={() => openGuide(1)}>
          {t('setup.openGuide')}
        </Button>
        <RecheckButton />
      </div>

      {open && (
        <div>
          <Step done={st.sbxFound} title={st.sbxFound ? t('setup.sbxOk') : t('setup.sbxMissing')} action={<InstallActions />}>
            {api.platform === 'linux' ? <LinuxInstallHelp /> : <Rich text={st.installer ? t('setup.installHint') : t('setup.noWinget')} />}
          </Step>

          {st.sbxFound && (
            <>
              <Step
                done={st.authOk}
                title={st.authOk ? t('setup.authOk') : st.authUnverified ? t('setup.authUnknown') : t('setup.authMissing')}
                action={<LoginAction />}
              >
                {st.authUnverified ? <Rich text={t('setup.unverified')} /> : <Rich text={t('setup.loginHint')} />}
                {st.authHint ? <div className="mt-1">{st.authHint}</div> : null}
              </Step>

              <Step
                done={st.policyOk}
                title={st.policyOk ? t('setup.policyOk', { mode: st.policyMode }) : st.policyUnverified ? t('setup.policyUnknown') : t('setup.policyMissing')}
                action={
                  st.policyUnverified ? null : (
                    <>
                      <select
                        className={`${inputCls} w-48`}
                        value={mode}
                        aria-label={t('wiz.policy.title')}
                        onChange={(e) => setMode(e.target.value as PolicyMode)}
                      >
                        <option value="balanced">{t('setup.policyRecommended')}</option>
                        <option value="allow-all">allow-all</option>
                        <option value="deny-all">deny-all</option>
                      </select>
                      <Button
                        size="sm"
                        variant="primary"
                        busy={policyInit.busy}
                        icon={<ShieldCheck className="size-3.5" />}
                        onClick={() => void policyInit.run(mode)}
                      >
                        {t('setup.policySet')}
                      </Button>
                    </>
                  )
                }
              >
                {st.policyUnverified ? <Rich text={t('setup.unverified')} /> : <Rich text={t('setup.policyHint')} />}
              </Step>

              {st.others.map((c) => (
                <Step key={c.id} done={false} title={`${c.name}: ${c.message}`}>
                  {c.hint || c.detail}
                </Step>
              ))}
              {st.error && (
                <Step done={false} title={t('setup.diagFailed')}>
                  {st.error}
                </Step>
              )}
            </>
          )}
        </div>
      )}
    </Card>
  )
}
