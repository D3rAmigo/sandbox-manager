import { agentInfo, agentLabel } from '@shared/agents'
import { APT_HOST } from '@shared/netmode'
import { portExposed, workspaceRisk } from '@shared/security'
import type { CmdResult, RecreatePlan, SecretEntry } from '@shared/types'
import {
  ArrowLeft,
  Bot,
  ChevronRight,
  FolderOpen,
  Lock,
  Monitor,
  Plus,
  RotateCcw,
  ShieldAlert,
  SquareTerminal,
  Stethoscope,
  Trash2,
  TriangleAlert,
  X
} from 'lucide-react'
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react'
import { forgetDesktop, openDesktop, rememberDesktop } from '../desktop'
import { Rich, useI18n } from '../i18n'
import { isProtected, setProtected, useProtected } from '../protect'
import { useStore } from '../store'
import { api, resultText } from '../util'
import { AgentPicker } from './Agents'
import { Button, Callout, Dialog, Field, IconButton, inputCls, Spinner, Suggest } from './ui'

type DialogState =
  | { kind: 'create' }
  | { kind: 'delete'; name: string }
  | { kind: 'recreate'; name: string }
  | { kind: 'custom'; name: string }
  | { kind: 'agentArgs'; name: string; agent: string }
  | { kind: 'output'; title: string; result: CmdResult }
  | { kind: 'confirm'; title: string; body: ReactNode; confirmLabel: string; danger?: boolean; typed?: string; onConfirm: () => void }

interface DialogApi {
  open: (d: DialogState) => void
  close: () => void
}

const Ctx = createContext<DialogApi | null>(null)
export const useDialogs = (): DialogApi => useContext(Ctx)!

export function DialogsProvider({ children }: { children: ReactNode }) {
  const [d, setD] = useState<DialogState | null>(null)
  const close = useCallback(() => setD(null), [])
  return (
    <Ctx.Provider value={{ open: setD, close }}>
      {children}
      {d?.kind === 'create' && <CreateDialog onClose={close} />}
      {d?.kind === 'delete' && <DeleteDialog name={d.name} onClose={close} />}
      {d?.kind === 'recreate' && <RecreateDialog name={d.name} onClose={close} />}
      {d?.kind === 'custom' && <CustomCommandDialog name={d.name} onClose={close} />}
      {d?.kind === 'agentArgs' && <AgentArgsDialog name={d.name} agent={d.agent} onClose={close} />}
      {d?.kind === 'output' && <OutputDialog title={d.title} result={d.result} onClose={close} />}
      {d?.kind === 'confirm' && <ConfirmDialog {...d} onClose={close} />}
    </Ctx.Provider>
  )
}

// ---------------------------------------------------------------------------

/** Warnings for settings that weaken the sandbox; they never block. */
export function RiskNote({ notes }: { notes: string[] }) {
  if (!notes.length) return null
  return (
    <div className="mt-2">
      <Callout tone="warn" icon={<TriangleAlert className="size-4 text-warn" />}>
        {notes.map((n) => (
          <p key={n} className="text-[12.5px]">
            {n}
          </p>
        ))}
      </Callout>
    </div>
  )
}

function ListEditor({ values, onChange, placeholder, pick }: { values: string[]; onChange: (v: string[]) => void; placeholder: string; pick?: boolean }) {
  const { t } = useI18n()
  return (
    <div className="space-y-1.5">
      {values.map((v, i) => (
        <div key={i} className="flex gap-1.5">
          <input
            className={`${inputCls} font-mono text-[12.5px]`}
            value={v}
            placeholder={placeholder}
            onChange={(e) => onChange(values.map((x, j) => (j === i ? e.target.value : x)))}
          />
          {pick && (
            <IconButton
              title={t('list.pickFolder')}
              onClick={async () => {
                const p = await api.pickFolder()
                if (p) onChange(values.map((x, j) => (j === i ? p + (x.endsWith(':ro') ? ':ro' : '') : x)))
              }}
            >
              <FolderOpen className="size-4" />
            </IconButton>
          )}
          {pick && (
            <label className="flex shrink-0 items-center gap-1 text-[12px] text-muted" title={t('list.readOnly')}>
              <input
                type="checkbox"
                checked={v.endsWith(':ro')}
                onChange={(e) => onChange(values.map((x, j) => (j === i ? (e.target.checked ? `${x.replace(/:ro$/, '')}:ro` : x.replace(/:ro$/, '')) : x)))}
              />
              :ro
            </label>
          )}
          <IconButton title={t('common.remove')} onClick={() => onChange(values.filter((_, j) => j !== i))}>
            <X className="size-4" />
          </IconButton>
        </div>
      ))}
      <Button size="sm" variant="subtle" icon={<Plus className="size-3.5" />} onClick={() => onChange([...values, ''])}>
        {t('common.add')}
      </Button>
    </div>
  )
}

type CreateKind = 'agent' | 'shell' | 'desktop'

function CreateDialog({ onClose }: { onClose: () => void }) {
  const { act, go, sandboxes } = useStore()
  const { t } = useI18n()
  const [agents, setAgents] = useState<string[]>([])
  const [secrets, setSecrets] = useState<SecretEntry[]>([])
  const [templates, setTemplates] = useState<string[]>([])
  const [name, setName] = useState('')
  const [agent, setAgent] = useState('claude')
  const [workspace, setWorkspace] = useState('')
  const [extra, setExtra] = useState<string[]>([])
  const [cpus, setCpus] = useState('')
  const [memory, setMemory] = useState('')
  const [ports, setPorts] = useState<string[]>([])
  const [template, setTemplate] = useState('')
  // Allows the Debian package source for this sandbox, so `sudo apt install` works from the start.
  const [apt, setApt] = useState(false)
  // What to create; chosen first, the settings follow.
  const [kind, setKind] = useState<CreateKind | null>(null)
  const desktop = kind === 'desktop'
  // null while unknown; false means the first desktop builds the template first.
  const [desktopReady, setDesktopReady] = useState<boolean | null>(null)
  const [phase, setPhase] = useState<'build' | 'create' | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [home, setHome] = useState('')
  const risk = (p: string) => {
    const r = p.trim() && home ? workspaceRisk(p, home) : null
    return r ? `${p.trim()}: ${t(`risk.${r}`)}` : null
  }
  const wsRisks = [risk(workspace)].filter((x): x is string => !!x)
  const extraRisks = extra.map(risk).filter((x): x is string => !!x)
  const portRisks = ports.filter((p) => p.trim() && portExposed(p)).map((p) => t('risk.port', { spec: p.trim() }))

  useEffect(() => {
    void api.agents().then(setAgents)
    void api.appInfo().then((i) => setHome(i.home))
    void api.secretList().then((r) => setSecrets(r.secrets))
    void api.templates().then(setTemplates)
    void api.desktopReady().then((r) => setDesktopReady(r === true))
  }, [])

  const nameTaken = sandboxes.some((s) => s.name === name.trim())
  const submit = async () => {
    setErr('')
    setBusy(true)
    // The template check may not have answered yet; ask again instead of rebuilding a template that exists.
    const ready = desktop && desktopReady === null ? (await api.desktopReady()) === true : desktopReady
    if (desktop && !ready) {
      setPhase('build')
      const b = await act('desktop-build', t('desktop.buildLabel'), () => api.desktopBuild(), t('desktop.buildOk'))
      if (!b.ok) {
        setPhase(null)
        setBusy(false)
        setErr(resultText(b))
        return
      }
      setDesktopReady(true)
    }
    setPhase('create')
    const r = await act(
      'create',
      t('create.label', { name }),
      () =>
        api.create({
          name: name.trim(),
          agent: kind === 'agent' ? agent : 'shell',
          workspace: workspace.trim() || undefined,
          extraWorkspaces: extra.filter((x) => x.trim()),
          cpus: cpus ? Number(cpus) : undefined,
          memory: memory.trim() || undefined,
          ports: ports.filter((x) => x.trim()),
          template: desktop ? undefined : template.trim() || undefined,
          desktop
        }),
      t('create.ok', { name })
    )
    setPhase(null)
    setBusy(false)
    if (r.ok) {
      const n = name.trim()
      // A failed rule does not undo the sandbox: the message says so, and the Network tab offers it again.
      if (apt) await act('policy', t('rule.addLabel', { rule: APT_HOST }), () => api.policyAdd('allow', APT_HOST, n), t('apt.done', { name: n }))
      onClose()
      go({ page: 'detail', name: n })
      if (desktop) {
        rememberDesktop(n)
        void act(`desk:${n}`, t('desktop.opening', { name: n }), () => openDesktop(n))
      }
    } else setErr(resultText(r))
  }

  const agentChoices = agents.filter((a) => a !== 'shell')
  const kinds: { id: CreateKind; icon: ReactNode; note?: string }[] = [
    { id: 'agent', icon: <Bot className="size-6" /> },
    { id: 'shell', icon: <SquareTerminal className="size-6" /> },
    { id: 'desktop', icon: <Monitor className="size-6" />, note: desktopReady === false ? t('create.kind.desktopFirst') : undefined }
  ]

  if (!kind) {
    return (
      <Dialog
        title={t('create.title')}
        icon={<Plus className="size-4 text-accent" />}
        onClose={onClose}
        width="max-w-2xl"
        footer={<Button onClick={onClose}>{t('common.cancel')}</Button>}
      >
        <p className="mb-3 text-[13px] text-muted">{t('create.kindQuestion')}</p>
        <div className="grid gap-2.5">
          {kinds.map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => {
                setKind(k.id)
                // A desktop is rarely used without installing something, so there it starts ticked.
                setApt(k.id === 'desktop')
                if (k.id === 'agent' && !agentChoices.includes(agent) && agentChoices[0]) setAgent(agentChoices[0])
              }}
              className="group flex items-center gap-4 rounded-xl border border-line bg-surface-2/40 p-4 text-left transition-colors hover:border-accent hover:bg-accent/10"
            >
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">{k.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-fg">{t(`create.kind.${k.id}`)}</span>
                <span className="mt-0.5 block text-[12.5px] leading-relaxed text-muted">{t(`create.kind.${k.id}Desc`)}</span>
                {k.note && <span className="mt-1 block text-[12px] text-warn">{k.note}</span>}
              </span>
              <ChevronRight className="size-5 shrink-0 text-muted group-hover:text-accent" />
            </button>
          ))}
        </div>
      </Dialog>
    )
  }

  return (
    <Dialog
      title={`${t('create.title')}: ${t(`create.kind.${kind}`)}`}
      icon={<Plus className="size-4 text-accent" />}
      onClose={busy ? () => {} : onClose}
      width="max-w-2xl"
      footer={
        <>
          <Button icon={<ArrowLeft className="size-4" />} onClick={() => setKind(null)} disabled={busy}>
            {t('create.back')}
          </Button>
          <div className="flex-1" />
          <Button onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" busy={busy} disabled={!name.trim() || nameTaken} onClick={submit}>
            {busy ? t('create.busy') : t('create.submit')}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <Field label={t('create.name')} hint={nameTaken ? <span className="text-bad">{t('create.nameTaken')}</span> : t('create.nameHint')}>
            <input autoFocus className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('create.namePlaceholder')} />
          </Field>
        </div>
        <div className="col-span-2">
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line bg-surface-2/40 p-3">
            <input type="checkbox" className="mt-0.5" checked={apt} onChange={(e) => setApt(e.target.checked)} disabled={busy} />
            <span className="min-w-0">
              <span className="block text-[13px] font-medium text-fg">{t('create.apt')}</span>
              <span className="mt-0.5 block text-[12px] leading-relaxed text-muted">
                <Rich text={t('create.aptHint', { host: APT_HOST })} />
              </span>
            </span>
          </label>
        </div>
        {desktop && desktopReady === false && (
          <div className="col-span-2">
            <Callout tone="warn" icon={<Monitor className="size-4 text-warn" />}>
              {t('desktop.firstBuild')}
            </Callout>
          </div>
        )}
        {kind === 'agent' && (
          <div className="col-span-2">
            <div className="mb-1 text-[12.5px] font-medium text-fg">{t('create.agent')}</div>
            <AgentPicker agents={agentChoices.length ? agentChoices : [agent]} value={agent} onChange={setAgent} secrets={secrets} />
          </div>
        )}
        <div className="col-span-2">
          <Field label={t('create.workspace')} hint={t('create.workspaceHint')}>
            <div className="flex gap-1.5">
              <input
                className={`${inputCls} font-mono text-[12.5px]`}
                value={workspace}
                onChange={(e) => setWorkspace(e.target.value)}
                placeholder={t('create.workspacePlaceholder')}
              />
              <Button icon={<FolderOpen className="size-4" />} onClick={async () => setWorkspace((await api.pickFolder()) ?? workspace)}>
                {t('create.pick')}
              </Button>
            </div>
          </Field>
          <RiskNote notes={wsRisks} />
        </div>
        <div className="col-span-2">
          <Field label={t('create.extra')} hint={t('create.extraHint')}>
            <ListEditor values={extra} onChange={setExtra} placeholder={t('create.extraPlaceholder')} pick />
          </Field>
          <RiskNote notes={extraRisks} />
        </div>
        <Field label={t('create.cpus')} hint={t('create.cpusHint')}>
          <input className={inputCls} type="number" min={0} value={cpus} onChange={(e) => setCpus(e.target.value)} placeholder={t('common.auto')} />
        </Field>
        <Field label={t('create.memory')} hint={t('create.memoryHint')}>
          <input className={inputCls} value={memory} onChange={(e) => setMemory(e.target.value)} placeholder={t('common.auto')} />
        </Field>
        <div className="col-span-2">
          <Field label={t('create.ports')} hint={t('create.portsHint')}>
            <ListEditor values={ports} onChange={setPorts} placeholder="8080:80" />
          </Field>
          <RiskNote notes={portRisks} />
        </div>
        <div className={desktop ? 'hidden' : 'col-span-2'}>
          <Field label={t('create.template')} hint={t('create.templateHint')}>
            <Suggest
              className={`${inputCls} font-mono text-[12.5px]`}
              value={template}
              onChange={setTemplate}
              suggestions={templates}
              placeholder={t('create.templatePlaceholder')}
            />
          </Field>
        </div>
      </div>
      {busy && (
        <div className="mt-4 flex items-center gap-2 text-[13px] text-muted">
          <Spinner /> {phase === 'build' ? t('desktop.buildBusy') : t('create.downloading')}
        </div>
      )}
      {err && (
        <div className="mt-4">
          <Callout tone="bad" icon={<TriangleAlert className="size-4 text-bad" />}>
            <pre className="whitespace-pre-wrap font-mono text-[12px]">{err}</pre>
          </Callout>
        </div>
      )}
    </Dialog>
  )
}

// ---------------------------------------------------------------------------

function TypeToConfirm({ name, value, onChange }: { name: string; value: string; onChange: (v: string) => void }) {
  const { t } = useI18n()
  return (
    <Field label={t('confirm.typeName', { name })}>
      <input
        autoFocus
        className={`${inputCls} font-mono`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          // Enter confirms the dialog once the name matches: the last button of the dialog is its confirm button.
          if (e.key !== 'Enter' || value !== name) return
          const buttons = e.currentTarget.closest('[role="dialog"]')?.querySelectorAll('button')
          const confirm = buttons?.[buttons.length - 1]
          if (confirm && !confirm.disabled) confirm.click()
        }}
        placeholder={name}
        spellCheck={false}
      />
    </Field>
  )
}

/** Shown instead of the Delete and Re-create dialogs for a sandbox the user marked as protected. */
function ProtectedBlock({ name, onClose }: { name: string; onClose: () => void }) {
  const { t } = useI18n()
  return (
    <Dialog
      title={t('protect.blockedTitle', { name })}
      icon={<Lock className="size-4 text-warn" />}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button onClick={() => setProtected(name, false)}>{t('protect.off')}</Button>
        </>
      }
    >
      <Callout tone="warn" icon={<Lock className="size-4 text-warn" />}>
        <Rich text={t('protect.blockedBody')} />
      </Callout>
    </Dialog>
  )
}

/** Stops a sandbox; a protected one only after the user confirms. */
/** Saves a sandbox's settings to a file the user picks. */
export function useExportPlan(): (name: string) => void {
  const { toast } = useStore()
  const { t } = useI18n()
  return (name: string) =>
    void api.exportPlan(name).then((r) => {
      if (r.ok) toast({ tone: 'ok', title: t('plan.exported'), body: r.path })
      else if (!r.canceled) toast({ tone: 'bad', title: t('plan.exportFailed'), body: r.error })
    })
}

/** Creates a sandbox from a settings file: the user picks the file, sees what is in it, and confirms. */
export function useImportPlan(): () => void {
  const { act, toast } = useStore()
  const { t } = useI18n()
  const dialogs = useDialogs()
  return () =>
    void (async () => {
      const r = await api.importPlan()
      if (!r.ok || !r.plan) {
        if (!r.canceled) toast({ tone: 'bad', title: t('plan.importFailed'), body: r.error })
        return
      }
      const plan = r.plan
      const c = plan.create
      const { home } = await api.appInfo()
      const wsRisk = (p: string) => {
        const risk = p.trim() && home ? workspaceRisk(p, home) : null
        return risk ? `${p.trim()}: ${t(`risk.${risk}`)}` : null
      }
      const risks = [
        ...(c.workspace ? [wsRisk(c.workspace)] : []),
        ...c.extraWorkspaces.map(wsRisk),
        ...c.ports.filter((p) => p.trim() && portExposed(p)).map((p) => t('risk.port', { spec: p.trim() }))
      ].filter((x): x is string => !!x)
      dialogs.open({
        kind: 'confirm',
        title: t('plan.importConfirmTitle', { name: c.name }),
        confirmLabel: t('plan.importConfirm'),
        body: (
          <div className="space-y-2 text-[13px]">
            <dl className="grid grid-cols-[110px_1fr] gap-y-1">
              <dt className="text-muted">{t('col.name')}</dt>
              <dd className="font-mono">{c.name}</dd>
              <dt className="text-muted">{t('col.agent')}</dt>
              <dd>{c.agent}</dd>
              <dt className="text-muted">{t('detail.workdir')}</dt>
              <dd className="font-mono break-all">{c.workspace || '–'}</dd>
              {c.extraWorkspaces.length > 0 && (
                <>
                  <dt className="text-muted">{t('recreate.extra')}</dt>
                  <dd className="font-mono break-all whitespace-pre-wrap">{c.extraWorkspaces.join('\n')}</dd>
                </>
              )}
              <dt className="text-muted">{t('col.ports')}</dt>
              <dd>{c.ports.length ? c.ports.join(', ') : '–'}</dd>
              {c.template && (
                <>
                  <dt className="text-muted">{t('plan.templateLabel')}</dt>
                  <dd className="font-mono break-all">{c.template}</dd>
                </>
              )}
              {c.desktop && (
                <>
                  <dt className="text-muted">{t('plan.desktopLabel')}</dt>
                  <dd>{t('common.yes')}</dd>
                </>
              )}
              <dt className="text-muted">{t('plan.rulesLabel')}</dt>
              <dd>{plan.rules.length}</dd>
            </dl>
            <RiskNote notes={risks} />
            {plan.notes.map((n) => (
              <div key={n} className="text-[12px] text-warn">
                {n}
              </div>
            ))}
            <div className="text-[12px] text-muted">{t('plan.importHint')}</div>
          </div>
        ),
        onConfirm: () => void act('create', t('plan.importLabel', { name: c.name }), () => api.createFromPlan(plan), t('plan.imported', { name: c.name }))
      })
    })()
}

export function useStopSandbox(): (name: string) => void {
  const { act } = useStore()
  const { t } = useI18n()
  const dialogs = useDialogs()
  return (name: string) => {
    const stop = () => void act(`sb:${name}`, t('sb.stopping', { name }), () => api.stop(name), t('sb.stopped', { name }))
    if (!isProtected(name)) return stop()
    dialogs.open({
      kind: 'confirm',
      title: t('protect.stopTitle', { name }),
      confirmLabel: t('protect.stopConfirm'),
      body: (
        <Callout tone="warn" icon={<Lock className="size-4 text-warn" />}>
          <Rich text={t('protect.stopBody')} />
        </Callout>
      ),
      onConfirm: stop
    })
  }
}

function DeleteDialog({ name, onClose }: { name: string; onClose: () => void }) {
  const { act, go, view } = useStore()
  const { t } = useI18n()
  const { has } = useProtected()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  if (has(name)) return <ProtectedBlock name={name} onClose={onClose} />
  return (
    <Dialog
      title={t('delete.title', { name })}
      icon={<Trash2 className="size-4 text-bad" />}
      onClose={busy ? () => {} : onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="danger"
            busy={busy}
            disabled={typed !== name}
            onClick={async () => {
              setBusy(true)
              const r = await act(`sb:${name}`, t('delete.label', { name }), () => api.remove(name), t('delete.ok', { name }))
              setBusy(false)
              if (r.ok) {
                forgetDesktop(name)
                onClose()
                if (view.page === 'detail') go({ page: 'overview' })
              }
            }}
          >
            {t('delete.submit')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Callout tone="bad" icon={<TriangleAlert className="size-4 text-bad" />}>
          <Rich text={t('delete.warning')} />
        </Callout>
        <TypeToConfirm name={name} value={typed} onChange={setTyped} />
      </div>
    </Dialog>
  )
}

function RecreateDialog({ name, onClose }: { name: string; onClose: () => void }) {
  const { act } = useStore()
  const { t } = useI18n()
  const [plan, setPlan] = useState<RecreatePlan | null>(null)
  const [err, setErr] = useState('')
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [cpus, setCpus] = useState('')
  const [memory, setMemory] = useState('')
  const { has } = useProtected()

  // biome-ignore lint/correctness/useExhaustiveDependencies: read the plan once per sandbox; a language switch must not reset the form.
  useEffect(() => {
    void api.recreatePlan(name).then((r) => {
      if (r.ok && r.plan) {
        setPlan(r.plan)
        if (r.plan.create.cpus !== undefined) setCpus(String(r.plan.create.cpus))
        if (r.plan.create.memory) setMemory(r.plan.create.memory)
      } else setErr(r.error ?? t('recreate.readFailed'))
    })
  }, [name])
  if (has(name)) return <ProtectedBlock name={name} onClose={onClose} />

  const c = plan?.create
  return (
    <Dialog
      title={t('recreate.title', { name })}
      icon={<RotateCcw className="size-4 text-warn" />}
      onClose={busy ? () => {} : onClose}
      width="max-w-2xl"
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="danger"
            busy={busy}
            disabled={!plan || typed !== name}
            onClick={async () => {
              if (!plan) return
              setBusy(true)
              const p: RecreatePlan = { ...plan, create: { ...plan.create, cpus: cpus ? Number(cpus) : undefined, memory: memory.trim() || undefined } }
              const r = await act(`sb:${name}`, t('recreate.label', { name }), () => api.recreate(name, p), t('recreate.ok', { name }))
              setBusy(false)
              if (r.ok) onClose()
              else setErr(resultText(r))
            }}
          >
            {busy ? t('recreate.busy') : t('recreate.submit')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Callout tone="bad" icon={<TriangleAlert className="size-4 text-bad" />}>
          <Rich text={t('recreate.warning')} />
        </Callout>
        {!plan && !err && (
          <div className="flex items-center gap-2 text-muted">
            <Spinner /> {t('recreate.reading')}
          </div>
        )}
        {c && (
          <div className="rounded-lg border border-line bg-surface-2 p-3 text-[13px]">
            <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-1.5">
              <dt className="text-muted">{t('create.agent')}</dt>
              <dd>{agentLabel(c.agent)}</dd>
              <dt className="text-muted">{t('recreate.workspace')}</dt>
              <dd className="font-mono text-[12px] break-all">{c.workspace ?? t('recreate.noWorkspace')}</dd>
              <dt className="text-muted">{t('recreate.extra')}</dt>
              <dd className="font-mono text-[12px] break-all">{c.extraWorkspaces.join('\n') || '–'}</dd>
              <dt className="text-muted">{t('create.ports')}</dt>
              <dd className="font-mono text-[12px]">{c.ports.join(', ') || '–'}</dd>
              <dt className="text-muted">{t('recreate.rules')}</dt>
              <dd className="font-mono text-[12px]">{plan!.rules.map((r) => `${r.decision} ${r.resources}`).join('\n') || '–'}</dd>
            </dl>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Field label={t('recreate.cpus')}>
                <input className={inputCls} type="number" min={0} value={cpus} onChange={(e) => setCpus(e.target.value)} placeholder={t('common.auto')} />
              </Field>
              <Field label={t('recreate.memory')}>
                <input className={inputCls} value={memory} onChange={(e) => setMemory(e.target.value)} placeholder={t('common.auto')} />
              </Field>
            </div>
          </div>
        )}
        {plan?.notes.length ? (
          <ul className="list-disc space-y-1 pl-5 text-[12.5px] text-muted">
            {plan.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        ) : null}
        {err && (
          <Callout tone="bad" icon={<TriangleAlert className="size-4 text-bad" />}>
            <pre className="whitespace-pre-wrap font-mono text-[12px]">{err}</pre>
          </Callout>
        )}
        {plan && <TypeToConfirm name={name} value={typed} onChange={setTyped} />}
      </div>
    </Dialog>
  )
}

function CustomCommandDialog({ name, onClose }: { name: string; onClose: () => void }) {
  const { openTerminal } = useStore()
  const { t } = useI18n()
  const [cmd, setCmd] = useState('')
  const run = () => {
    if (!cmd.trim()) return
    onClose()
    void openTerminal(name, 'custom', cmd)
  }
  return (
    <Dialog
      title={t('custom.title', { name })}
      icon={<SquareTerminal className="size-4 text-accent" />}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" disabled={!cmd.trim()} onClick={run}>
            {t('custom.run')}
          </Button>
        </>
      }
    >
      <Field label={t('custom.label')} hint={<Rich text={t('custom.hint', { name })} />}>
        <input
          autoFocus
          className={`${inputCls} font-mono`}
          value={cmd}
          onChange={(e) => setCmd(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && run()}
          placeholder="htop"
          spellCheck={false}
        />
      </Field>
    </Dialog>
  )
}

function AgentArgsDialog({ name, agent, onClose }: { name: string; agent: string; onClose: () => void }) {
  const { openTerminal } = useStore()
  const { t } = useI18n()
  const example = agentInfo(agent)?.argsExample
  const [args, setArgs] = useState('')
  const run = () => {
    if (!args.trim()) return
    onClose()
    void openTerminal(name, 'agent-args', args)
  }
  const hintVars = { agent: agentLabel(agent), name, example: example ?? '' }
  return (
    <Dialog
      title={t('args.title', { name })}
      icon={<SquareTerminal className="size-4 text-accent" />}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" disabled={!args.trim()} onClick={run}>
            {t('args.run')}
          </Button>
        </>
      }
    >
      <Field label={t('args.label')} hint={<Rich text={example ? t('args.hint', hintVars) : t('args.hintNoExample', hintVars)} />}>
        <input
          autoFocus
          className={`${inputCls} font-mono`}
          value={args}
          onChange={(e) => setArgs(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && run()}
          placeholder={example ?? '--help'}
          spellCheck={false}
        />
      </Field>
    </Dialog>
  )
}

function OutputDialog({ title, result, onClose }: { title: string; result: CmdResult; onClose: () => void }) {
  const { t } = useI18n()
  return (
    <Dialog
      title={title}
      icon={<Stethoscope className="size-4 text-accent" />}
      onClose={onClose}
      width="max-w-4xl"
      footer={<Button onClick={onClose}>{t('common.close')}</Button>}
    >
      <div className="mb-2 text-[12px] text-muted">{t('common.exitCode', { code: result.code ?? '–' })}</div>
      <pre className="selectable max-h-[60vh] overflow-auto rounded-lg bg-[var(--term-bg)] p-3 font-mono text-[12px] leading-relaxed text-[#e6e6e6] whitespace-pre-wrap">
        {(result.stdout + (result.stderr ? `\n${result.stderr}` : '')).trim() || t('common.noOutput')}
      </pre>
    </Dialog>
  )
}

function ConfirmDialog({
  title,
  body,
  confirmLabel,
  danger,
  typed,
  onConfirm,
  onClose
}: {
  title: string
  body: ReactNode
  confirmLabel: string
  danger?: boolean
  typed?: string
  onConfirm: () => void
  onClose: () => void
}) {
  const [typedText, setTypedText] = useState('')
  const { t } = useI18n()
  return (
    <Dialog
      title={title}
      icon={<ShieldAlert className={danger ? 'size-4 text-bad' : 'size-4 text-warn'} />}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            disabled={!!typed && typedText !== typed}
            onClick={() => {
              onClose()
              onConfirm()
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {body}
        {typed && <TypeToConfirm name={typed} value={typedText} onChange={setTypedText} />}
      </div>
    </Dialog>
  )
}
