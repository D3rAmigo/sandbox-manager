import { agentLabel } from '@shared/agents'
import { ArrowLeft, Bot, Boxes, Copy, FileJson, FolderOpen, GitCompare, Info, RefreshCw, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useI18n } from '../i18n'
import { ProtectedBadge } from '../protect'
import { useStore } from '../store'
import { api, fmtDate, fmtRelative, portLabel } from '../util'
import { SandboxNetwork } from './Network'
import { QuickActions, SandboxMenu } from './Overview'
import { Badge, Card, cx, Empty, IconButton, SectionTitle, Segmented, Spinner, StatusBadge } from './ui'
import { ChangesTab, FilesTab } from './Workspace'

// biome-ignore lint/suspicious/noExplicitAny: `sbx inspect --json` has no published schema; every field is optional here.
type Inspect = Record<string, any>

const isEmpty = (v: unknown) => v === undefined || v === null || v === ''

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="py-1.5 text-muted">{k}</dt>
      <dd className="selectable min-w-0 py-1.5 break-words">{isEmpty(children) ? '–' : children}</dd>
    </>
  )
}

/** A monospace value; shows a dash when the value is missing (sbx inspect leaves out fields it does not know). */
function Mono({ children, size = 12 }: { children?: string | null; size?: number }) {
  if (isEmpty(children)) return <>–</>
  return (
    <span className="font-mono whitespace-pre-line" style={{ fontSize: size }}>
      {children}
    </span>
  )
}

/** "version · running since uptime", with whichever part sbx reported; undefined when it reported neither. */
function daemonText(t: (key: 'detail.daemonSince', params: { version: string; uptime: string }) => string, version: unknown, uptime: unknown) {
  if (isEmpty(version) && isEmpty(uptime)) return undefined
  if (isEmpty(uptime)) return String(version)
  if (isEmpty(version)) return String(uptime)
  return t('detail.daemonSince', { version: String(version), uptime: String(uptime) })
}

/** A value with a button that copies it, for IDs and paths. */
function Copyable({ value, children }: { value?: string | null; children: React.ReactNode }) {
  const { t } = useI18n()
  const { toast } = useStore()
  if (isEmpty(value)) return <>–</>
  return (
    <span className="inline-flex max-w-full items-start gap-1">
      <span className="min-w-0 break-all">{children}</span>
      <button
        type="button"
        title={t('common.copy')}
        aria-label={t('common.copy')}
        className="mt-px shrink-0 rounded p-0.5 text-muted transition-colors hover:bg-surface-3 hover:text-fg"
        onClick={() => {
          void navigator.clipboard.writeText(String(value))
          toast({ tone: 'info', title: t('detail.copied') })
        }}
      >
        <Copy className="size-3.5" />
      </button>
    </span>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="p-4">
      <SectionTitle>{title}</SectionTitle>
      <dl className="grid grid-cols-[150px_1fr] text-[13px]">{children}</dl>
    </Card>
  )
}

function DetailsTab({ data }: { data: Inspect }) {
  const { t } = useI18n()
  const mounts: { host_path: string; container_target: string; read_only: boolean }[] = data.host_mounts ?? []
  const workdir: string | undefined = data.effective_working_dir || data.working_dir
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Group title={t('detail.general')}>
        <Row k={t('detail.id')}>
          <Copyable value={data.id}>
            <Mono>{data.id}</Mono>
          </Copyable>
        </Row>
        <Row k={t('col.agent')}>{agentLabel(String(data.agent ?? ''))}</Row>
        <Row k={t('col.created')}>{fmtDate(data.created_at)}</Row>
        <Row k={t('detail.createdWith')}>{data.created_version}</Row>
        <Row k={t('detail.workdir')}>
          <Copyable value={workdir}>
            <Mono>{workdir}</Mono>
          </Copyable>
        </Row>
      </Group>
      <Group title={t('detail.runtime')}>
        <Row k={t('col.status')}>{data.state}</Row>
        <Row k={t('detail.uptime')}>{data.uptime}</Row>
        <Row k={t('detail.sessions')}>{data.sessions == null ? undefined : String(data.sessions)}</Row>
        <Row k={t('detail.auth')}>{data.auth_mode}</Row>
        <Row k={t('detail.daemon')}>{daemonText(t, data.daemon_version, data.daemon_uptime)}</Row>
      </Group>
      <Group title={t('detail.imageNet')}>
        <Row k={t('detail.image')}>
          <Copyable value={data.image}>
            <Mono>{data.image}</Mono>
          </Copyable>
        </Row>
        <Row k={t('detail.kits')}>
          <Mono size={11.5}>{(data.kits ?? []).join('\n')}</Mono>
        </Row>
        <Row k={t('detail.network')}>{data.network}</Row>
        <Row k={t('detail.policyScope')}>{data.network_policy?.scope}</Row>
        <Row k={t('detail.proxy')}>
          <Copyable value={data.proxy}>
            <Mono>{data.proxy}</Mono>
          </Copyable>
        </Row>
      </Group>
      <Group title={t('detail.mcp')}>
        <Row k={t('col.status')}>{data.mcp_gateway ? t('detail.mcpOn', { mode: data.mcp_mode ?? '' }) : t('detail.mcpOff')}</Row>
        <Row k={t('detail.mcpServers')}>{data.mcp_servers?.length ? data.mcp_servers.join(', ') : undefined}</Row>
      </Group>
      <Card className="p-4 xl:col-span-2">
        <SectionTitle>{t('detail.mounts')}</SectionTitle>
        {mounts.length === 0 ? (
          <div className="text-[13px] text-muted">–</div>
        ) : (
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-[12px] text-muted">
                <th className="pb-1.5 font-medium">{t('detail.mountHost')}</th>
                <th className="pb-1.5 font-medium">{t('detail.mountTarget')}</th>
                <th className="pb-1.5 font-medium">{t('detail.mountMode')}</th>
              </tr>
            </thead>
            <tbody>
              {mounts.map((m) => (
                <tr key={m.host_path + m.container_target} className="border-t border-line">
                  <td className="selectable py-1.5 pr-3 font-mono text-[12px]">
                    <Copyable value={m.host_path}>{m.host_path}</Copyable>
                  </td>
                  <td className="selectable py-1.5 pr-3 font-mono text-[12px]">
                    <Copyable value={m.container_target}>{m.container_target}</Copyable>
                  </td>
                  <td className="py-1.5">
                    <Badge tone={m.read_only ? 'neutral' : 'accent'}>{m.read_only ? t('detail.ro') : t('detail.rw')}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  )
}

type DetailTab = 'details' | 'files' | 'changes' | 'network' | 'raw'
const TABS: DetailTab[] = ['details', 'files', 'changes', 'network', 'raw']
const asTab = (v?: string): DetailTab | undefined => (TABS.includes(v as DetailTab) ? (v as DetailTab) : undefined)

export function Detail({ name, tab: initialTab }: { name: string; tab?: string }) {
  const { sandboxes, go, toast } = useStore()
  const { t } = useI18n()
  const sb = sandboxes.find((s) => s.name === name)
  const [tab, setTab] = useState<DetailTab>(asTab(initialTab) ?? 'details')
  const [data, setData] = useState<Inspect | null>(null)
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(false)

  const load = async () => {
    setLoading(true)
    const r = await api.inspect(name)
    setLoading(false)
    if (r.ok && r.data) {
      setData(r.data)
      setErr('')
    } else setErr((r.stderr || r.error || t('detail.inspectFailed')).trim())
  }
  useEffect(() => {
    const next = asTab(initialTab)
    if (next) setTab(next)
  }, [initialTab])
  // Reload inspect when the sandbox's status changes (e.g. after start/stop).
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload only when the sandbox or its status changes, not on every render.
  useEffect(() => {
    if (sb) void load()
  }, [name, sb?.status, sb?.id])

  if (!sb) {
    return (
      <div className="p-6">
        <button type="button" className="mb-4 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg" onClick={() => go({ page: 'overview' })}>
          <ArrowLeft className="size-4" /> {t('detail.back')}
        </button>
        <Empty icon={<Boxes className="size-10" />} title={t('detail.notFound', { name })} />
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <div className="page-x pt-4">
        <button type="button" className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg" onClick={() => go({ page: 'overview' })}>
          <ArrowLeft className="size-4" /> {t('detail.back')}
        </button>
        <div className="flex items-center gap-4">
          <div
            className={cx(
              'flex size-12 items-center justify-center rounded-xl',
              sb.status === 'running' ? 'bg-accent/15 text-accent' : 'bg-surface-3 text-muted'
            )}
          >
            <Boxes className="size-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[22px] font-semibold">{sb.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
              <StatusBadge status={sb.status} />
              <ProtectedBadge name={sb.name} />
              <Badge tone="accent">
                <Bot className="size-3" />
                {agentLabel(sb.agent)}
              </Badge>
              <span>{t('card.created', { date: fmtDate(sb.created_at) })}</span>
              <span>· {t('card.used', { when: fmtRelative(sb.last_used_at) })}</span>
              {sb.ports.length > 0 && <span>· {t('detail.ports', { ports: sb.ports.map(portLabel).join(', ') })}</span>}
            </div>
          </div>
          <QuickActions sb={sb} />
          <SandboxMenu sb={sb} />
        </div>
        <div className="mt-4 flex items-center gap-3 border-b border-line pb-3">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              {
                value: 'details',
                label: (
                  <>
                    <Info className="size-3.5" /> {t('detail.tabDetails')}
                  </>
                )
              },
              {
                value: 'files',
                label: (
                  <>
                    <FolderOpen className="size-3.5" /> {t('detail.tabFiles')}
                  </>
                )
              },
              {
                value: 'changes',
                label: (
                  <>
                    <GitCompare className="size-3.5" /> {t('detail.tabChanges')}
                  </>
                )
              },
              {
                value: 'network',
                label: (
                  <>
                    <ShieldCheck className="size-3.5" /> {t('detail.tabNetwork')}
                  </>
                )
              },
              {
                value: 'raw',
                label: (
                  <>
                    <FileJson className="size-3.5" /> sbx inspect
                  </>
                )
              }
            ]}
          />
          <div className="flex-1" />
          {(tab === 'details' || tab === 'raw') && (
            <IconButton title={t('detail.reloadInspect')} onClick={() => void load()}>
              <RefreshCw className={cx('size-4', loading && 'animate-spin')} />
            </IconButton>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto page-x py-4">
        {tab === 'network' ? (
          <SandboxNetwork sb={sb} />
        ) : tab === 'files' ? (
          <FilesTab sb={sb} />
        ) : tab === 'changes' ? (
          <ChangesTab sb={sb} />
        ) : err ? (
          <div className="text-bad">{err}</div>
        ) : !data ? (
          <div className="flex items-center gap-2 text-muted">
            <Spinner /> sbx inspect …
          </div>
        ) : tab === 'details' ? (
          <DetailsTab data={data} />
        ) : (
          <Card className="relative">
            <IconButton
              title={t('common.copy')}
              className="absolute right-2 top-2"
              onClick={() => {
                void navigator.clipboard.writeText(JSON.stringify(data, null, 2))
                toast({ tone: 'info', title: t('detail.jsonCopied') })
              }}
            >
              <Copy className="size-4" />
            </IconButton>
            <pre className="selectable overflow-auto p-4 font-mono text-[12px] leading-relaxed">{JSON.stringify(data, null, 2)}</pre>
          </Card>
        )}
      </div>
    </div>
  )
}
