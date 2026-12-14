// Setup guide: walks through installing Docker Sandboxes, signing in and choosing a network
// policy, then gives a short tour of the app. Opens by itself on the first start.
// While the user follows a step elsewhere (a terminal tab, "Show me"), it shrinks to a
// small "Continue guide" button and comes back when an install or sign-in tab ends.

import type { MessageKey } from '@shared/i18n'
import type { PolicyMode } from '@shared/types'
import {
  ArrowLeft,
  ArrowRight,
  Boxes,
  Check,
  CircleCheck,
  CircleX,
  Compass,
  Download,
  Hand,
  History,
  KeyRound,
  LogIn,
  PartyPopper,
  Plus,
  ShieldCheck,
  SquareTerminal,
  X
} from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Rich, useI18n } from '../i18n'
import { useStore, type View } from '../store'
import { api } from '../util'
import { useDialogs } from './dialogs'
import { LinuxInstallHelp } from './LinuxHelp'
import { LanguagePicker, LookPicker, ThemePicker } from './Settings'
import { HypervisorAction, hypervisorProblem, InstallActions, LoginAction, RecheckButton, SBX_DOCS, usePolicyInit, useSetupStatus } from './Setup'
import { Button, cx, Spinner } from './ui'

type StepId = 'welcome' | 'install' | 'login' | 'policy' | 'sandboxes' | 'credentials' | 'terminals' | 'network' | 'activity' | 'done'

interface StepDef {
  id: StepId
  nav: MessageKey
  icon: ReactNode
}

const STEPS: StepDef[] = [
  { id: 'welcome', nav: 'wiz.welcome.nav', icon: <Hand className="size-4" /> },
  { id: 'install', nav: 'wiz.install.nav', icon: <Download className="size-4" /> },
  { id: 'login', nav: 'wiz.login.nav', icon: <LogIn className="size-4" /> },
  { id: 'policy', nav: 'wiz.policy.nav', icon: <ShieldCheck className="size-4" /> },
  { id: 'sandboxes', nav: 'wiz.sb.nav', icon: <Boxes className="size-4" /> },
  { id: 'credentials', nav: 'wiz.cred.nav', icon: <KeyRound className="size-4" /> },
  { id: 'terminals', nav: 'wiz.term.nav', icon: <SquareTerminal className="size-4" /> },
  { id: 'network', nav: 'wiz.net.nav', icon: <ShieldCheck className="size-4" /> },
  { id: 'activity', nav: 'wiz.act.nav', icon: <History className="size-4" /> },
  { id: 'done', nav: 'wiz.done.nav', icon: <PartyPopper className="size-4" /> }
]

// ---------------------------------------------------------------------------

function Heading({ icon, title }: { icon: ReactNode; title: string }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">{icon}</div>
      <h2 id="guide-title" className="text-[20px] font-semibold">
        {title}
      </h2>
    </div>
  )
}

function P({ k }: { k: MessageKey }) {
  const { t } = useI18n()
  return (
    <p className="mb-3 text-[13.5px] leading-relaxed text-fg/90">
      <Rich text={t(k)} />
    </p>
  )
}

function Bullets({ keys }: { keys: MessageKey[] }) {
  const { t } = useI18n()
  return (
    <ul className="mb-4 space-y-2">
      {keys.map((k) => (
        <li key={k} className="flex gap-2.5 text-[13px] leading-relaxed">
          <Check className="mt-0.5 size-4 shrink-0 text-accent" />
          <span>
            <Rich text={t(k)} />
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Green or red status line for a setup step. */
function Status({ ok, okText, badText, checking }: { ok: boolean; okText: string; badText: string; checking?: boolean }) {
  const { t } = useI18n()
  if (checking)
    return (
      <div className="mb-4 flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2.5 text-[13px] text-muted">
        <Spinner /> {t('wiz.checking')}
      </div>
    )
  return (
    <div
      className={cx(
        'mb-4 flex items-center gap-2 rounded-lg border px-3 py-2.5 text-[13px] font-medium',
        ok ? 'border-ok/30 bg-ok/10 text-ok' : 'border-bad/30 bg-bad/10 text-bad'
      )}
    >
      {ok ? <CircleCheck className="size-4" /> : <CircleX className="size-4" />}
      {ok ? okText : badText}
    </div>
  )
}

function NeedSbx() {
  const { t } = useI18n()
  return <div className="mb-4 rounded-lg border border-line bg-surface-2 px-3 py-2.5 text-[13px] text-muted">{t('wiz.needSbx')}</div>
}

function ShowMe({ view }: { view: View }) {
  const { go, minimizeGuide } = useStore()
  const { t } = useI18n()
  return (
    <Button
      icon={<Compass className="size-4" />}
      onClick={() => {
        minimizeGuide()
        go(view)
      }}
    >
      {t('wiz.showMe')}
    </Button>
  )
}

// ---------------------------------------------------------------------------

function WelcomeStep() {
  const { t } = useI18n()
  return (
    <>
      <Heading icon={<Hand className="size-5" />} title={t('wiz.welcome.title')} />
      <P k="wiz.welcome.p1" />
      <P k="wiz.welcome.p2" />
      <P k="wiz.welcome.p3" />
      <div className="mt-5 rounded-lg border border-line bg-surface-2/60 p-4">
        <div className="mb-3 text-[12px] font-semibold uppercase tracking-wide text-muted">{t('wiz.welcome.prefs')}</div>
        <div className="flex flex-wrap gap-3">
          <LanguagePicker />
          <ThemePicker />
          <LookPicker />
        </div>
      </div>
    </>
  )
}

function InstallStep() {
  const { t } = useI18n()
  const { minimizeGuide } = useStore()
  const st = useSetupStatus()
  const hv = hypervisorProblem(st.hypervisor)
  return (
    <>
      <Heading icon={<Download className="size-5" />} title={t('wiz.install.title')} />
      <P k="wiz.install.p1" />
      {st.hypervisor === 'ok' && <Status ok okText={t('wiz.hv.ok')} badText="" />}
      {hv && (
        <>
          <Status ok={false} okText="" badText={hv === 'bios' ? t('setup.hvBios') : t('setup.hvOff')} />
          <div className="mb-4 text-[13px] text-muted">
            {hv === 'bios' ? <Rich text={t('setup.hvBiosHint')} /> : localStorage.getItem('hvPending') === '1' ? t('setup.hvPending') : t('setup.hvOffHint')}
          </div>
          <div className="mb-5 flex flex-wrap gap-2">
            {hv === 'off' && <HypervisorAction onLeave={minimizeGuide} />}
            <RecheckButton />
          </div>
        </>
      )}
      <Status checking={!st.known} ok={st.sbxFound} okText={t('wiz.install.ok')} badText={t('wiz.install.missing')} />
      {st.known && !st.sbxFound && (
        <>
          {api.platform === 'linux' ? <LinuxInstallHelp /> : <P k={st.installer ? 'wiz.install.how' : 'setup.noWinget'} />}
          <div className="flex flex-wrap gap-2">
            <InstallActions onLeave={minimizeGuide} />
            <RecheckButton />
          </div>
        </>
      )}
      {st.sbxFound && (
        <Button size="sm" variant="subtle" onClick={() => api.openExternal(SBX_DOCS)}>
          {t('setup.docs')}
        </Button>
      )}
    </>
  )
}

function LoginStep() {
  const { t } = useI18n()
  const { minimizeGuide } = useStore()
  const st = useSetupStatus()
  return (
    <>
      <Heading icon={<LogIn className="size-5" />} title={t('wiz.login.title')} />
      <P k="wiz.login.p1" />
      {st.known && !st.sbxFound ? (
        <NeedSbx />
      ) : (
        <>
          <Status
            checking={!st.known}
            ok={st.authOk}
            okText={t('wiz.login.ok')}
            badText={st.authUnverified ? t('setup.authUnknown') : t('wiz.login.missing')}
          />
          {st.known && !st.authOk && (
            <>
              <P k={st.authUnverified ? 'setup.unverified' : 'wiz.login.how'} />
              <div className="flex flex-wrap gap-2">
                <LoginAction onLeave={minimizeGuide} />
                <RecheckButton />
              </div>
            </>
          )}
        </>
      )}
    </>
  )
}

const MODES: { mode: PolicyMode; text: MessageKey }[] = [
  { mode: 'balanced', text: 'wiz.policy.balanced' },
  { mode: 'allow-all', text: 'wiz.policy.allowAll' },
  { mode: 'deny-all', text: 'wiz.policy.denyAll' }
]

function PolicyStep({ mode, setMode, init }: { mode: PolicyMode; setMode: (m: PolicyMode) => void; init: ReturnType<typeof usePolicyInit> }) {
  const { t } = useI18n()
  const st = useSetupStatus()
  return (
    <>
      <Heading icon={<ShieldCheck className="size-5" />} title={t('wiz.policy.title')} />
      <P k="wiz.policy.p1" />
      {st.known && !st.sbxFound ? (
        <NeedSbx />
      ) : !st.known ? (
        <Status checking ok={false} okText="" badText="" />
      ) : st.policyOk ? (
        <Status ok okText={t('wiz.policy.ok', { mode: st.policyMode })} badText="" />
      ) : st.policyUnverified ? (
        <>
          <Status ok={false} okText="" badText={t('setup.policyUnknown')} />
          <P k="setup.unverified" />
          <RecheckButton />
        </>
      ) : (
        <>
          <div className="mb-4 space-y-2" role="radiogroup" aria-label={t('wiz.policy.title')}>
            {MODES.map((m) => (
              <label
                key={m.mode}
                className={cx(
                  'flex cursor-pointer gap-3 rounded-lg border p-3 transition-colors',
                  mode === m.mode ? 'border-accent bg-accent/10' : 'border-line hover:bg-surface-2'
                )}
              >
                <input type="radio" name="policy" className="mt-1" checked={mode === m.mode} onChange={() => setMode(m.mode)} />
                <span>
                  <span className="block font-mono text-[13px] font-semibold">{m.mode}</span>
                  <span className="block text-[12.5px] text-muted">{t(m.text)}</span>
                </span>
              </label>
            ))}
          </div>
          <Button variant="primary" busy={init.busy} icon={<ShieldCheck className="size-4" />} onClick={() => void init.run(mode)}>
            {t('wiz.policy.apply')}
          </Button>
          <p className="mt-3 text-[12.5px] text-muted">{t('wiz.policy.nextHint')}</p>
        </>
      )}
    </>
  )
}

function TourStep({ icon, title, intro, bullets, view }: { icon: ReactNode; title: MessageKey; intro: MessageKey; bullets: MessageKey[]; view: View }) {
  const { t } = useI18n()
  return (
    <>
      <Heading icon={icon} title={t(title)} />
      <P k={intro} />
      <Bullets keys={bullets} />
      <ShowMe view={view} />
    </>
  )
}

function DoneStep() {
  const { t } = useI18n()
  const { closeGuide } = useStore()
  const dialogs = useDialogs()
  const st = useSetupStatus()
  const pending = [
    !st.sbxFound && t('wiz.item.install'),
    st.sbxFound && !st.authOk && t('wiz.item.login'),
    st.sbxFound && !st.policyOk && t('wiz.item.policy')
  ].filter(Boolean) as string[]
  return (
    <>
      <Heading icon={<PartyPopper className="size-5" />} title={t('wiz.done.title')} />
      <P k="wiz.done.p1" />
      {st.known && pending.length > 0 && (
        <div className="mb-4 rounded-lg border border-warn/35 bg-warn/10 px-3 py-2.5 text-[13px]">{t('wiz.done.pending', { items: pending.join(', ') })}</div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="primary"
          disabled={!st.sbxFound}
          icon={<Plus className="size-4" />}
          onClick={() => {
            closeGuide()
            dialogs.open({ kind: 'create' })
          }}
        >
          {t('wiz.done.create')}
        </Button>
        <Button icon={<Check className="size-4" />} onClick={closeGuide}>
          {t('wiz.done.finish')}
        </Button>
      </div>
    </>
  )
}

type PolicyProps = Parameters<typeof PolicyStep>[0]

function StepContent({ id, policy }: { id: StepId; policy: PolicyProps }) {
  switch (id) {
    case 'welcome':
      return <WelcomeStep />
    case 'install':
      return <InstallStep />
    case 'login':
      return <LoginStep />
    case 'policy':
      return <PolicyStep {...policy} />
    case 'sandboxes':
      return (
        <TourStep
          icon={<Boxes className="size-5" />}
          title="wiz.sb.title"
          intro="wiz.sb.p1"
          bullets={['wiz.sb.b1', 'wiz.sb.b2', 'wiz.sb.b3', 'wiz.sb.b4']}
          view={{ page: 'overview' }}
        />
      )
    case 'credentials':
      return (
        <TourStep
          icon={<KeyRound className="size-5" />}
          title="wiz.cred.title"
          intro="wiz.cred.p1"
          bullets={['wiz.cred.b1', 'wiz.cred.b2', 'wiz.cred.b3']}
          view={{ page: 'credentials' }}
        />
      )
    case 'terminals':
      return (
        <TourStep
          icon={<SquareTerminal className="size-5" />}
          title="wiz.term.title"
          intro="wiz.term.p1"
          bullets={['wiz.term.b1', 'wiz.term.b2', 'wiz.term.b3', 'wiz.term.b4']}
          view={{ page: 'terminals' }}
        />
      )
    case 'network':
      return (
        <TourStep
          icon={<ShieldCheck className="size-5" />}
          title="wiz.net.title"
          intro="wiz.net.p1"
          bullets={['wiz.net.b1', 'wiz.net.b2', 'wiz.net.b3', 'wiz.net.b4']}
          view={{ page: 'network' }}
        />
      )
    case 'activity':
      return (
        <TourStep
          icon={<History className="size-5" />}
          title="wiz.act.title"
          intro="wiz.act.p1"
          bullets={['wiz.act.b1', 'wiz.act.b2']}
          view={{ page: 'activity' }}
        />
      )
    case 'done':
      return <DoneStep />
  }
}

/**
 * Done marks in the step list. The three setup steps are done when the check passes, wherever
 * the user is; every other step once the user has moved past it (or is on the last step).
 */
function useStepDone(reached: number): Partial<Record<StepId, boolean>> {
  const st = useSetupStatus()
  const done: Partial<Record<StepId, boolean>> = {}
  STEPS.forEach((s, i) => {
    done[s.id] = i < reached || (s.id === 'done' && i === reached)
  })
  done.install = st.known && st.sbxFound
  done.login = st.known && st.authOk
  done.policy = st.known && st.policyOk
  return done
}

export function Guide() {
  const { guide, setGuideStep, closeGuide, openGuide } = useStore()
  const { t } = useI18n()
  const done = useStepDone(guide.reached)
  const st = useSetupStatus()
  const [policyMode, setPolicyMode] = useState<PolicyMode>('balanced')
  const policyInit = usePolicyInit()
  const panel = useRef<HTMLDivElement>(null)
  const step = Math.min(Math.max(guide.step, 0), STEPS.length - 1)
  const current = STEPS[step]

  useEffect(() => {
    if (!guide.open || guide.minimized) return
    // Focus moves into the dialog when it opens, not on every step, so keyboard users keep their place.
    panel.current?.focus()
    const k = (e: KeyboardEvent) => e.key === 'Escape' && closeGuide()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [guide.open, guide.minimized, closeGuide])

  if (!guide.open) return null

  if (guide.minimized) {
    return (
      <button
        type="button"
        onClick={() => openGuide(step)}
        className="fixed bottom-4 left-[112px] z-40 flex items-center gap-2.5 rounded-full border border-accent/40 bg-surface px-4 py-2.5 text-[13px] font-medium shadow-2xl anim-pop hover:bg-surface-2"
      >
        <Compass className="size-4 text-accent" />
        {t('wiz.resume')}
        <span className="text-muted">· {t('wiz.stepOf', { n: step + 1, total: STEPS.length })}</span>
      </button>
    )
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-6 anim-fade">
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-title"
        className="flex h-[min(640px,100%)] w-full max-w-4xl overflow-hidden rounded-xl border border-line-strong bg-surface shadow-2xl outline-none anim-pop"
      >
        <aside className="flex w-56 shrink-0 flex-col border-r border-line bg-surface-2/60 p-3">
          <div className="mb-3 flex items-center gap-2 px-2 pt-1 text-[13px] font-semibold">
            <Compass className="size-4 text-accent" />
            {t('wiz.title')}
          </div>
          <ol className="space-y-0.5">
            {STEPS.map((s, i) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setGuideStep(i)}
                  aria-current={i === step ? 'step' : undefined}
                  className={cx(
                    'flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors',
                    i === step ? 'bg-accent/15 text-fg' : 'text-muted hover:bg-surface-3 hover:text-fg'
                  )}
                >
                  <span
                    className={cx(
                      'flex size-6 shrink-0 items-center justify-center rounded-full border text-[11px]',
                      done[s.id] ? 'border-ok/40 bg-ok/15 text-ok' : i === step ? 'border-accent text-accent' : 'border-line'
                    )}
                  >
                    {done[s.id] ? <Check className="size-3.5" /> : i + 1}
                  </span>
                  <span className="truncate">{t(s.nav)}</span>
                </button>
              </li>
            ))}
          </ol>
        </aside>
        <section className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-2 px-6 pt-4 text-[12px] text-muted">
            <span className="flex-1">{t('wiz.stepOf', { n: step + 1, total: STEPS.length })}</span>
            <button
              type="button"
              title={t('wiz.close')}
              aria-label={t('wiz.close')}
              onClick={closeGuide}
              className="rounded p-1 hover:bg-surface-3 hover:text-fg"
            >
              <X className="size-4" />
            </button>
          </div>
          <div key={current.id} className="min-h-0 flex-1 overflow-auto px-8 pb-4 pt-2 anim-fade">
            <StepContent id={current.id} policy={{ mode: policyMode, setMode: setPolicyMode, init: policyInit }} />
          </div>
          <div className="flex items-center gap-2 border-t border-line bg-surface-2/60 px-6 py-3">
            <Button variant="subtle" onClick={closeGuide}>
              {t('wiz.later')}
            </Button>
            <div className="flex-1" />
            <Button disabled={step === 0} icon={<ArrowLeft className="size-4" />} onClick={() => setGuideStep(step - 1)}>
              {t('common.back')}
            </Button>
            {step < STEPS.length - 1 ? (
              <Button
                variant="primary"
                busy={policyInit.busy}
                onClick={async () => {
                  // On the policy step, "Next" sets up the chosen policy first.
                  const needsPolicy = current.id === 'policy' && st.known && st.sbxFound && st.authOk && !st.policyOk && !st.policyUnverified
                  if (needsPolicy && !(await policyInit.run(policyMode))) return
                  setGuideStep(step + 1)
                }}
              >
                {t('common.next')}
                <ArrowRight className="size-4" />
              </Button>
            ) : (
              <Button variant="primary" icon={<Check className="size-4" />} onClick={closeGuide}>
                {t('wiz.done.finish')}
              </Button>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
