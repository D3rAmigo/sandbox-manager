import { agentLabel } from '@shared/agents'
import type { Sandbox } from '@shared/types'
import {
  Bot,
  Boxes,
  Cable,
  Ellipsis,
  FileJson,
  Folder,
  LayoutGrid,
  List,
  Monitor,
  Play,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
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
import { useStore } from '../store'
import { api, fmtDate, fmtRelative, portLabel, shortPath } from '../util'
import { useDialogs } from './dialogs'
import { SetupPanel } from './Setup'
import { Badge, Button, Callout, Card, cx, Empty, IconButton, inputCls, Segmented, Spinner, StatusBadge } from './ui'

export function SandboxMenu({ sb, align = 'right' }: { sb: Sandbox; align?: 'left' | 'right' }) {
  const { openTerminal, act, go } = useStore()
  const { t } = useI18n()
  const dialogs = useDialogs()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('mousedown', h)
    return () => window.removeEventListener('mousedown', h)
  }, [open])
  const running = sb.status === 'running'
  const item = (icon: React.ReactNode, label: string, fn: () => void, danger?: boolean) => (
    <button
      type="button"
      role="menuitem"
      onClick={(e) => {
        e.stopPropagation()
        setOpen(false)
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
          className={cx(
            'absolute top-9 z-30 w-64 rounded-lg border border-line-strong bg-surface p-1 shadow-2xl anim-pop',
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          {item(<Bot className="size-4" />, t('menu.agent'), () => void openTerminal(sb.name, 'agent'))}
          {item(<StepForward className="size-4" />, t('menu.agentContinue'), () => void openTerminal(sb.name, 'agent-continue'))}
          {item(<SlidersHorizontal className="size-4" />, t('menu.agentArgs'), () => dialogs.open({ kind: 'agentArgs', name: sb.name, agent: sb.agent }))}
          {item(<SquareTerminal className="size-4" />, t('menu.shell'), () => void openTerminal(sb.name, 'shell'))}
          {item(<UserCog className="size-4" />, t('menu.shellRoot'), () => void openTerminal(sb.name, 'shell-root'))}
          {item(<SquareTerminal className="size-4" />, t('menu.custom'), () => dialogs.open({ kind: 'custom', name: sb.name }))}
          <div className="my-1 h-px bg-line" />
          {item(<FileJson className="size-4" />, t('menu.details'), () => go({ page: 'detail', name: sb.name, tab: 'details' }))}
          {item(<ShieldCheck className="size-4" />, t('menu.network'), () => go({ page: 'detail', name: sb.name, tab: 'network' }))}
          <div className="my-1 h-px bg-line" />
          {running
            ? item(
                <Square className="size-4" />,
                t('menu.stop'),
                () => void act(`sb:${sb.name}`, t('sb.stopping', { name: sb.name }), () => api.stop(sb.name), t('sb.stopped', { name: sb.name }))
              )
            : item(
                <Play className="size-4" />,
                t('menu.start'),
                () => void act(`sb:${sb.name}`, t('sb.starting', { name: sb.name }), () => api.start(sb.name), t('sb.started', { name: sb.name }))
              )}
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
      ) : (
        <Button size="sm" variant="primary" icon={<Bot className="size-3.5" />} onClick={() => void openTerminal(sb.name, 'agent')}>
          {t('quick.agent')}
        </Button>
      )}
      <Button size="sm" icon={<SquareTerminal className="size-3.5" />} onClick={() => void openTerminal(sb.name, 'shell')}>
        {t('quick.shell')}
      </Button>
      {running ? (
        <Button
          size="sm"
          variant="subtle"
          busy={!!b}
          icon={<Square className="size-3.5" />}
          onClick={() => void act(`sb:${sb.name}`, t('sb.stopping', { name: sb.name }), () => api.stop(sb.name), t('sb.stopped', { name: sb.name }))}
        >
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

function SandboxCard({ sb }: { sb: Sandbox }) {
  const { go, busy } = useStore()
  const { t } = useI18n()
  const b = busy[`sb:${sb.name}`]
  return (
    <Card
      onClick={() => go({ page: 'detail', name: sb.name })}
      className="group flex cursor-pointer flex-col gap-3 p-4 transition-all duration-150 hover:-translate-y-px hover:border-line-strong hover:bg-surface-2/60"
    >
      <div className="flex items-start gap-3">
        <div
          className={cx(
            'flex size-10 shrink-0 items-center justify-center rounded-lg',
            sb.status === 'running' ? 'bg-accent/15 text-accent' : 'bg-surface-3 text-muted'
          )}
        >
          <Boxes className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold">{sb.name}</div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <StatusBadge status={sb.status} />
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

function SandboxTable({ items }: { items: Sandbox[] }) {
  const { go } = useStore()
  const { t } = useI18n()
  return (
    <Card className="overflow-visible">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-line text-left text-[12px] text-muted">
            <th className="px-4 py-2.5 font-medium">{t('col.name')}</th>
            <th className="px-2 font-medium">{t('col.status')}</th>
            <th className="px-2 font-medium">{t('col.agent')}</th>
            <th className="px-2 font-medium">{t('col.workspaces')}</th>
            <th className="px-2 font-medium">{t('col.ports')}</th>
            <th className="px-2 font-medium">{t('col.created')}</th>
            <th className="px-2 font-medium">{t('col.used')}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {items.map((sb) => (
            <tr
              key={sb.name}
              onClick={() => go({ page: 'detail', name: sb.name })}
              className="cursor-pointer border-b border-line last:border-0 hover:bg-surface-2/70"
            >
              <td className="px-4 py-2.5 font-semibold">{sb.name}</td>
              <td className="px-2">
                <StatusBadge status={sb.status} />
              </td>
              <td className="px-2">{agentLabel(sb.agent)}</td>
              <td className="max-w-64 truncate px-2 text-muted" title={sb.workspaces.join('\n')}>
                {sb.workspaces.map(shortPath).join(', ') || '–'}
              </td>
              <td className="px-2 text-muted">{sb.ports.map(portLabel).join(', ') || '–'}</td>
              <td className="px-2 whitespace-nowrap text-muted">{fmtDate(sb.created_at)}</td>
              <td className="px-2 whitespace-nowrap text-muted">{fmtRelative(sb.last_used_at)}</td>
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

export function Overview() {
  const { sandboxes, loading, refresh, health } = useStore()
  const { t } = useI18n()
  const dialogs = useDialogs()
  const sbxOk = !health || health.kind === 'ok'
  const [mode, setMode] = useState<'cards' | 'list'>(() => (localStorage.getItem('viewMode') === 'list' ? 'list' : 'cards'))
  const [q, setQ] = useState('')
  const [spinning, setSpinning] = useState(false)
  useEffect(() => localStorage.setItem('viewMode', mode), [mode])
  const items = sandboxes.filter(
    (s) =>
      !q || s.name.toLowerCase().includes(q.toLowerCase()) || s.agent.includes(q.toLowerCase()) || agentLabel(s.agent).toLowerCase().includes(q.toLowerCase())
  )
  const running = sandboxes.filter((s) => s.status === 'running').length

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-6 pb-4 pt-5">
        <div className="flex-1">
          <h1 className="text-[22px] font-semibold">{t('overview.title')}</h1>
          <div className="text-[12.5px] text-muted">{t('overview.summary', { total: sandboxes.length, running })}</div>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-muted" />
          <input
            className={`${inputCls} w-52 pl-8`}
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
          icon={<RefreshCw className={cx('size-4', spinning && 'animate-spin')} />}
          onClick={async () => {
            setSpinning(true)
            await refresh(false)
            setTimeout(() => setSpinning(false), 300)
          }}
        >
          {t('common.reload')}
        </Button>
        <Button variant="primary" disabled={!sbxOk} icon={<Plus className="size-4" />} onClick={() => dialogs.open({ kind: 'create' })}>
          {t('overview.new')}
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-6 pb-6">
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
              <SandboxCard key={sb.name} sb={sb} />
            ))}
          </div>
        ) : (
          <SandboxTable items={items} />
        )}
      </div>
    </div>
  )
}
