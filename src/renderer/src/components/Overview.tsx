import { agentLabel } from '@shared/agents'
import type { CmdResult, Sandbox } from '@shared/types'
import {
  Bot,
  Boxes,
  Cable,
  Ellipsis,
  FileDown,
  FileJson,
  FileUp,
  Folder,
  LayoutGrid,
  List,
  ListChecks,
  Lock,
  Monitor,
  Play,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  ShieldOff,
  SlidersHorizontal,
  Square,
  SquareTerminal,
  StepForward,
  Stethoscope,
  Trash2,
  TriangleAlert,
  UserCog,
  Wrench
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { isDesktop, openDesktop } from '../desktop'
import { useI18n } from '../i18n'
import { ProtectedBadge, useProtected } from '../protect'
import { useStore } from '../store'
import { api, fmtDate, fmtRelative, portLabel, shortPath } from '../util'
import { useDialogs, useExportPlan, useImportPlan, useStopSandbox } from './dialogs'
import { SetupPanel } from './Setup'
import { Badge, Button, Callout, Card, cx, Empty, IconButton, inputCls, Segmented, Spinner, StatusBadge } from './ui'

export function SandboxMenu({ sb, align = 'right' }: { sb: Sandbox; align?: 'left' | 'right' }) {
  const { openTerminal, act, go } = useStore()
  const { t } = useI18n()
  const dialogs = useDialogs()
  const { has: isProtected, toggle: toggleProtected } = useProtected()
  const stop = useStopSandbox()
  const exportPlan = useExportPlan()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const close = (refocus: boolean) => {
    setOpen(false)
    if (refocus) ref.current?.querySelector<HTMLElement>('button[aria-haspopup]')?.focus()
  }
  useEffect(() => {
    if (!open) return
    // Clicking or tabbing anywhere else (the search box, another page element) closes the menu.
    const outside = (e: Event) => !ref.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('mousedown', outside)
    window.addEventListener('focusin', outside)
    menuRef.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus()
    return () => {
      window.removeEventListener('mousedown', outside)
      window.removeEventListener('focusin', outside)
    }
  }, [open])
  const onMenuKey = (e: React.KeyboardEvent) => {
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])]
    const at = items.indexOf(document.activeElement as HTMLElement)
    const move = (to: number) => {
      e.preventDefault()
      items[(to + items.length) % items.length]?.focus()
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close(true)
    } else if (e.key === 'ArrowDown') move(at + 1)
    else if (e.key === 'ArrowUp') move(at < 0 ? -1 : at - 1)
    else if (e.key === 'Home') move(0)
    else if (e.key === 'End') move(-1)
    else if (e.key === 'Tab') close(false)
  }
  const running = sb.status === 'running'
  const item = (icon: React.ReactNode, label: string, fn: () => void, danger?: boolean) => (
    <button
      type="button"
      role="menuitem"
      onClick={(e) => {
        e.stopPropagation()
        close(true)
        fn()
      }}
      className={cx('flex w-full items-center gap-2.5 rounded px-2.5 py-1.5 text-left text-[13px] hover:bg-surface-3', danger && 'text-bad')}
    >
      {icon}
      {label}
    </button>
  )
  return (
    <div className="relative" ref={ref} onClick={(e) => e.stopPropagation()}>
      <IconButton title={t('menu.more')} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Ellipsis className="size-4" />
      </IconButton>
      {open && (
        <div
          role="menu"
          ref={menuRef}
          onKeyDown={onMenuKey}
          className={cx(
            'absolute top-9 z-30 w-64 rounded-lg border border-line-strong bg-surface p-1 shadow-2xl anim-pop',
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          {/* A plain shell sandbox has no agent: these entries would only open a shell again. */}
          {sb.agent !== 'shell' && (
            <>
              {item(<Bot className="size-4" />, t('menu.agent'), () => void openTerminal(sb.name, 'agent'))}
              {item(<StepForward className="size-4" />, t('menu.agentContinue'), () => void openTerminal(sb.name, 'agent-continue'))}
              {item(<SlidersHorizontal className="size-4" />, t('menu.agentArgs'), () => dialogs.open({ kind: 'agentArgs', name: sb.name, agent: sb.agent }))}
            </>
          )}
          {item(<SquareTerminal className="size-4" />, t('menu.shell'), () => void openTerminal(sb.name, 'shell'))}
          {item(<UserCog className="size-4" />, t('menu.shellRoot'), () => void openTerminal(sb.name, 'shell-root'))}
          {item(<SquareTerminal className="size-4" />, t('menu.custom'), () => dialogs.open({ kind: 'custom', name: sb.name }))}
          <div className="my-1 h-px bg-line" />
          {item(<FileJson className="size-4" />, t('menu.details'), () => go({ page: 'detail', name: sb.name, tab: 'details' }))}
          {item(<ShieldCheck className="size-4" />, t('menu.network'), () => go({ page: 'detail', name: sb.name, tab: 'network' }))}
          <div className="my-1 h-px bg-line" />
          {running
            ? item(<Square className="size-4" />, t('menu.stop'), () => stop(sb.name))
            : item(
                <Play className="size-4" />,
                t('menu.start'),
                () => void act(`sb:${sb.name}`, t('sb.starting', { name: sb.name }), () => api.start(sb.name), t('sb.started', { name: sb.name }))
              )}
          {item(
            isProtected(sb.name) ? <ShieldOff className="size-4" /> : <Lock className="size-4" />,
            isProtected(sb.name) ? t('protect.off') : t('protect.on'),
            () => toggleProtected(sb.name)
          )}
          {item(<FileDown className="size-4" />, t('plan.export'), () => exportPlan(sb.name))}
          {item(<RotateCcw className="size-4" />, t('menu.recreate'), () => dialogs.open({ kind: 'recreate', name: sb.name }), true)}
          {item(<Trash2 className="size-4" />, t('menu.delete'), () => dialogs.open({ kind: 'delete', name: sb.name }), true)}
        </div>
      )}
    </div>
  )
}

export function QuickActions({ sb }: { sb: Sandbox }) {
  const { openTerminal, act, busy } = useStore()
  const { t } = useI18n()
  const stop = useStopSandbox()
  const running = sb.status === 'running'
  const b = busy[`sb:${sb.name}`]
  const desk = busy[`desk:${sb.name}`]
  return (
    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      {isDesktop(sb) ? (
        <Button
          size="sm"
          variant="primary"
          busy={!!desk}
          icon={<Monitor className="size-3.5" />}
          onClick={() => void act(`desk:${sb.name}`, t('desktop.opening', { name: sb.name }), () => openDesktop(sb.name))}
        >
          {t('quick.desktop')}
        </Button>
      ) : sb.agent !== 'shell' ? (
        <Button size="sm" variant="primary" icon={<Bot className="size-3.5" />} onClick={() => void openTerminal(sb.name, 'agent')}>
          {t('quick.agent')}
        </Button>
      ) : null}
      <Button
        size="sm"
        variant={isDesktop(sb) || sb.agent !== 'shell' ? 'default' : 'primary'}
        icon={<SquareTerminal className="size-3.5" />}
        onClick={() => void openTerminal(sb.name, 'shell')}
      >
        {t('quick.shell')}
      </Button>
      {running ? (
        <Button size="sm" variant="subtle" busy={!!b} icon={<Square className="size-3.5" />} onClick={() => stop(sb.name)}>
          {t('menu.stop')}
        </Button>
      ) : (
        <Button
          size="sm"
          variant="subtle"
          busy={!!b}
          icon={<Play className="size-3.5" />}
          onClick={() => void act(`sb:${sb.name}`, t('sb.starting', { name: sb.name }), () => api.start(sb.name), t('sb.started', { name: sb.name }))}
        >
          {t('menu.start')}
        </Button>
      )}
    </div>
  )
}

function Meta({ icon, children, title }: { icon: React.ReactNode; children: React.ReactNode; title?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2 text-[12.5px] text-muted" title={title}>
      <span className="shrink-0 opacity-80">{icon}</span>
      <span className="min-w-0 truncate">{children}</span>
    </div>
  )
}

/** Selection mode of the overview: cards and rows get a checkbox and a click ticks it. */
interface Select {
  on: boolean
  has: (name: string) => boolean
  toggle: (name: string) => void
}

function SandboxCard({ sb, select }: { sb: Sandbox; select: Select }) {
  const { go, busy } = useStore()
  const { t } = useI18n()
  const b = busy[`sb:${sb.name}`]
  return (
    <Card
      onClick={() => (select.on ? select.toggle(sb.name) : go({ page: 'detail', name: sb.name }))}
      className={cx(
        // No transform on hover: it makes the card its own stacking layer, and the open menu of one card then slips under the next card.
        // A card that holds the focus (menu open) stays above its neighbours.
        'group relative flex cursor-pointer flex-col gap-3 p-4 transition-colors duration-150 hover:border-line-strong hover:bg-surface-2/60 focus-within:z-30',
        select.on && select.has(sb.name) && 'border-accent bg-accent/5'
      )}
    >
      <div className="flex items-start gap-3">
        {select.on && (
          <input
            type="checkbox"
            className="mt-3 size-4 shrink-0"
            aria-label={sb.name}
            checked={select.has(sb.name)}
            onClick={(e) => e.stopPropagation()}
            onChange={() => select.toggle(sb.name)}
          />
        )}
        <div
          className={cx(
            'flex size-10 shrink-0 items-center justify-center rounded-lg',
            sb.status === 'running' ? 'bg-accent/15 text-accent' : 'bg-surface-3 text-muted'
          )}
        >
          <Boxes className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <button
            type="button"
            className="block max-w-full truncate rounded text-left text-[15px] font-semibold hover:underline"
            onClick={(e) => {
              e.stopPropagation()
              go({ page: 'detail', name: sb.name })
            }}
          >
            {sb.name}
          </button>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <StatusBadge status={sb.status} />
            <ProtectedBadge name={sb.name} />
            <Badge tone="accent">
              <Bot className="size-3" />
              {agentLabel(sb.agent)}
            </Badge>
            {b && (
              <Badge tone="warn">
                <Spinner className="size-3 text-warn" />
                {b}
              </Badge>
            )}
          </div>
        </div>
        <SandboxMenu sb={sb} />
      </div>
      <div className="space-y-1.5">
        <Meta icon={<Folder className="size-3.5" />} title={sb.workspaces.join('\n')}>
          {sb.workspaces.length ? sb.workspaces.map(shortPath).join(', ') : t('card.noWorkspace')}
        </Meta>
        <Meta icon={<Cable className="size-3.5" />}>{sb.ports.length ? sb.ports.map(portLabel).join(', ') : t('card.noPorts')}</Meta>
        <div className="flex gap-4">
          <Meta icon={<Plus className="size-3.5" />} title={fmtDate(sb.created_at)}>
            {t('card.created', { date: fmtDate(sb.created_at) })}
          </Meta>
          <Meta icon={<RefreshCw className="size-3.5" />} title={fmtDate(sb.last_used_at)}>
            {t('card.used', { when: fmtRelative(sb.last_used_at) })}
          </Meta>
        </div>
      </div>
      <div className="mt-auto border-t border-line pt-3">
        <QuickActions sb={sb} />
      </div>
    </Card>
  )
}

function SandboxTable({ items, select }: { items: Sandbox[]; select: Select }) {
  const { go } = useStore()
  const { t } = useI18n()
  return (
    <Card className="overflow-visible">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-line text-left text-[12px] text-muted">
            {select.on && <th className="w-9 pl-4" />}
            <th className="px-4 py-2.5 font-medium">{t('col.name')}</th>
            <th className="px-2 font-medium">{t('col.status')}</th>
            <th className="px-2 font-medium">{t('col.agent')}</th>
            <th className="hidden px-2 font-medium xl:table-cell">{t('col.workspaces')}</th>
            <th className="hidden px-2 font-medium xl:table-cell">{t('col.ports')}</th>
            <th className="hidden px-2 font-medium 2xl:table-cell">{t('col.created')}</th>
            <th className="hidden px-2 font-medium lg:table-cell">{t('col.used')}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {items.map((sb) => (
            <tr
              key={sb.name}
              onClick={() => (select.on ? select.toggle(sb.name) : go({ page: 'detail', name: sb.name }))}
              className={cx('cursor-pointer border-b border-line last:border-0 hover:bg-surface-2/70', select.on && select.has(sb.name) && 'bg-accent/5')}
            >
              {select.on && (
                <td className="w-9 pl-4">
                  <input
                    type="checkbox"
                    className="size-4"
                    aria-label={sb.name}
                    checked={select.has(sb.name)}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => select.toggle(sb.name)}
                  />
                </td>
              )}
              <td className="px-4 py-2.5 font-semibold">
                <button
                  type="button"
                  className="rounded text-left font-semibold hover:underline"
                  onClick={(e) => {
                    e.stopPropagation()
                    go({ page: 'detail', name: sb.name })
                  }}
                >
                  {sb.name}
                </button>
              </td>
              <td className="px-2">
                <span className="inline-flex items-center gap-1.5">
                  <StatusBadge status={sb.status} />
                  <ProtectedBadge name={sb.name} />
                </span>
              </td>
              <td className="px-2">{agentLabel(sb.agent)}</td>
              <td className="hidden max-w-64 truncate px-2 text-muted xl:table-cell" title={sb.workspaces.join('\n')}>
                {sb.workspaces.map(shortPath).join(', ') || '–'}
              </td>
              <td className="hidden px-2 text-muted xl:table-cell">{sb.ports.map(portLabel).join(', ') || '–'}</td>
              <td className="hidden px-2 whitespace-nowrap text-muted 2xl:table-cell">{fmtDate(sb.created_at)}</td>
              <td className="hidden px-2 whitespace-nowrap text-muted lg:table-cell">{fmtRelative(sb.last_used_at)}</td>
              <td className="px-2 py-1.5">
                <div className="flex items-center justify-end gap-1">
                  <QuickActions sb={sb} />
                  <SandboxMenu sb={sb} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

export function HealthBanner() {
  const { health, act, refresh, busy, repairSocket } = useStore()
  const dialogs = useDialogs()
  const [diag, setDiag] = useState(false)
  const { t } = useI18n()
  // A missing sbx is handled by the setup panel (with an install button).
  if (!health || health.kind === 'ok' || health.kind === 'missing') return null
  const title = health.kind === 'daemon-down' ? t('healthBanner.daemonDown') : t('healthBanner.error')
  return (
    <div className="mb-4 anim-fade">
      <Callout tone="bad" icon={<TriangleAlert className="size-4 text-bad" />}>
        <div className="font-semibold">{title}</div>
        <div className="mt-0.5 text-muted">{health.detail}</div>
        <div className="mt-0.5 font-mono text-[11.5px] text-muted">{health.sbxPath}</div>
        <div className="mt-2.5 flex gap-2">
          <Button
            size="sm"
            busy={diag}
            icon={<Stethoscope className="size-3.5" />}
            onClick={async () => {
              setDiag(true)
              const r = await api.diagnose()
              setDiag(false)
              dialogs.open({ kind: 'output', title: 'sbx diagnose', result: r })
            }}
          >
            sbx diagnose
          </Button>
          {health.kind === 'daemon-down' && health.stuckSocket && (
            <Button size="sm" variant="primary" icon={<Wrench className="size-3.5" />} busy={!!busy.daemon} onClick={() => void repairSocket()}>
              {t('repair.button')}
            </Button>
          )}
          {health.kind === 'daemon-down' && !health.stuckSocket && (
            <Button
              size="sm"
              icon={<Power className="size-3.5" />}
              onClick={() => void act('daemon', t('healthBanner.daemonStartLabel'), () => api.daemonStart(), t('healthBanner.daemonStarted'))}
            >
              {t('healthBanner.startDaemon')}
            </Button>
          )}
          <Button size="sm" variant="subtle" icon={<RefreshCw className="size-3.5" />} onClick={() => void refresh(false)}>
            {t('common.recheck')}
          </Button>
        </div>
      </Callout>
    </div>
  )
}

/** Start or stop several sandboxes at once. Protected sandboxes are never stopped this way. */
function BulkBar({ items, picked, setPicked }: { items: Sandbox[]; picked: Set<string>; setPicked: (s: Set<string>) => void }) {
  const { sandboxes, act } = useStore()
  const { t } = useI18n()
  const dialogs = useDialogs()
  const { has } = useProtected()
  const chosen = sandboxes.filter((s) => picked.has(s.name))
  const toStart = chosen.filter((s) => s.status !== 'running')
  const stoppable = chosen.filter((s) => s.status === 'running' && !has(s.name))
  const skipped = chosen.filter((s) => s.status === 'running' && has(s.name))

  // One call per sandbox, one report at the end: which ones worked and which did not.
  const run = (key: string, label: string, names: string[], fn: (n: string) => Promise<CmdResult>, done: string) =>
    act(
      key,
      label,
      async () => {
        const failed: string[] = []
        for (const n of names) {
          const r = await fn(n)
          if (!r.ok) failed.push(`${n}: ${r.error ?? r.stderr}`.trim())
        }
        return failed.length
          ? { ok: false, code: 1, stdout: '', stderr: failed.join('\n'), error: failed.join('\n') }
          : { ok: true, code: 0, stdout: '', stderr: '' }
      },
      done
    )

  const start = () =>
    void run(
      'bulk',
      t('select.startLabel'),
      toStart.map((s) => s.name),
      (n) => api.start(n),
      t('select.started', { count: toStart.length })
    )
  const stop = () =>
    dialogs.open({
      kind: 'confirm',
      title: t('select.stopTitle', { count: stoppable.length }),
      confirmLabel: t('menu.stop'),
      danger: true,
      body: (
        <div className="space-y-2 text-[13px]">
          <ul className="list-disc pl-5 font-mono">
            {stoppable.map((s) => (
              <li key={s.name}>{s.name}</li>
            ))}
          </ul>
          {skipped.length > 0 && <div className="text-warn">{t('select.skipped', { names: skipped.map((s) => s.name).join(', ') })}</div>}
        </div>
      ),
      onConfirm: () =>
        void run(
          'bulk',
          t('select.stopLabel'),
          stoppable.map((s) => s.name),
          (n) => api.stop(n),
          t('select.stopped', { count: stoppable.length })
        )
    })

  return (
    <div
      className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface-2/60 px-3 py-2 text-[13px] anim-fade"
      role="toolbar"
      aria-label={t('select.toggle')}
    >
      <span className="font-medium">{t('select.count', { count: picked.size })}</span>
      <Button size="sm" variant="subtle" onClick={() => setPicked(new Set(items.map((s) => s.name)))}>
        {t('select.all')}
      </Button>
      <Button size="sm" variant="subtle" disabled={picked.size === 0} onClick={() => setPicked(new Set())}>
        {t('select.none')}
      </Button>
      <span className="flex-1" />
      {skipped.length > 0 && <span className="text-[12px] text-warn">{t('select.skippedShort', { count: skipped.length })}</span>}
      <Button size="sm" icon={<Play className="size-3.5" />} disabled={toStart.length === 0} onClick={start}>
        {t('select.start', { count: toStart.length })}
      </Button>
      <Button size="sm" icon={<Square className="size-3.5" />} disabled={stoppable.length === 0} onClick={stop}>
        {t('select.stop', { count: stoppable.length })}
      </Button>
    </div>
  )
}

export function Overview() {
  const { sandboxes, loading, refresh, health } = useStore()
  const { t } = useI18n()
  const dialogs = useDialogs()
  const importPlan = useImportPlan()
  const sbxOk = !health || health.kind === 'ok'
  const [mode, setMode] = useState<'cards' | 'list'>(() => (localStorage.getItem('viewMode') === 'list' ? 'list' : 'cards'))
  const [q, setQ] = useState('')
  const [spinning, setSpinning] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  useEffect(() => localStorage.setItem('viewMode', mode), [mode])
  // A sandbox that is gone (deleted, or renamed by a re-create) cannot stay ticked.
  useEffect(() => {
    setPicked((p) =>
      p.size && [...p].some((n) => !sandboxes.some((s) => s.name === n)) ? new Set([...p].filter((n) => sandboxes.some((s) => s.name === n))) : p
    )
  }, [sandboxes])
  const select: Select = {
    on: selecting,
    has: (n) => picked.has(n),
    toggle: (n) =>
      setPicked((p) => {
        const next = new Set(p)
        if (!next.delete(n)) next.add(n)
        return next
      })
  }
  const items = sandboxes.filter(
    (s) =>
      !q || s.name.toLowerCase().includes(q.toLowerCase()) || s.agent.includes(q.toLowerCase()) || agentLabel(s.agent).toLowerCase().includes(q.toLowerCase())
  )
  const running = sandboxes.filter((s) => s.status === 'running').length

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 page-x pb-4 pt-5">
        <div className="flex-1">
          <h1 className="text-[22px] font-semibold">{t('overview.title')}</h1>
          <div className="text-[12.5px] text-muted">{t('overview.summary', { total: sandboxes.length, running })}</div>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-muted" />
          <input
            className={`${inputCls} w-40 pl-8 xl:w-52`}
            placeholder={t('overview.search')}
            aria-label={t('overview.search')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'cards', label: <LayoutGrid className="size-4" />, title: t('overview.cards') },
            { value: 'list', label: <List className="size-4" />, title: t('overview.list') }
          ]}
        />
        <Button
          variant={selecting ? 'primary' : 'default'}
          icon={<ListChecks className="size-4" />}
          aria-pressed={selecting}
          onClick={() => {
            setSelecting((s) => !s)
            setPicked(new Set())
          }}
        >
          {t('select.toggle')}
        </Button>
        <Button
          icon={<RefreshCw className={cx('size-4', spinning && 'animate-spin')} />}
          onClick={async () => {
            setSpinning(true)
            await refresh(false)
            setTimeout(() => setSpinning(false), 300)
          }}
        >
          {t('common.reload')}
        </Button>
        <Button disabled={!sbxOk} icon={<FileUp className="size-4" />} title={t('plan.importHintShort')} onClick={importPlan}>
          {t('plan.import')}
        </Button>
        <Button variant="primary" disabled={!sbxOk} icon={<Plus className="size-4" />} onClick={() => dialogs.open({ kind: 'create' })}>
          {t('overview.new')}
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto page-x pb-6">
        {selecting && <BulkBar items={items} picked={picked} setPicked={setPicked} />}
        <SetupPanel />
        <HealthBanner />
        {loading ? (
          <div className="flex items-center gap-2 py-10 text-muted">
            <Spinner /> {t('overview.loading')}
          </div>
        ) : items.length === 0 ? (
          !sbxOk ? null : (
            <Empty icon={<Boxes className="size-10" />} title={q ? t('overview.noMatches') : t('overview.empty')}>
              {!q && t('overview.emptyHint')}
            </Empty>
          )
        ) : mode === 'cards' ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(340px,1fr))] gap-4">
            {items.map((sb) => (
              <SandboxCard key={sb.name} sb={sb} select={select} />
            ))}
          </div>
        ) : (
          <SandboxTable items={items} select={select} />
        )}
      </div>
    </div>
  )
}
