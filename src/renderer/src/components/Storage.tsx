import type { MessageKey } from '@shared/i18n'
import { formatBytes, parseDf, type StorageSandbox } from '@shared/storage'
import type { Sandbox } from '@shared/types'
import { Database, HardDrive, RefreshCw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Rich, useI18n } from '../i18n'
import { useProtected } from '../protect'
import { useStore } from '../store'
import { api, fmtRelative, resultText } from '../util'
import { useDialogs } from './dialogs'
import { useLoader } from './Network'
import { Button, Callout, Card, cx, IconButton, SectionTitle, Spinner } from './ui'

/** sbx's own names for the rows, in the app's words. */
const ROW_LABELS: Record<string, MessageKey> = {
  containers: 'storage.row.containers',
  images: 'storage.row.images',
  'local volumes': 'storage.row.volumes',
  volumes: 'storage.row.volumes',
  'kit registry cache': 'storage.row.cache',
  'build cache': 'storage.row.cache'
}

/** One bar: the filled part is the share of the largest value; the lighter part of it can be reclaimed. */
function Bar({ value, reclaimable, max }: { value: number | null; reclaimable?: number | null; max: number }) {
  const width = value && max ? Math.max(2, (value / max) * 100) : 0
  const free = value && reclaimable ? Math.min(100, (reclaimable / value) * 100) : 0
  return (
    <div className="h-2.5 overflow-hidden rounded-full bg-surface-3" role="presentation">
      <div className="flex h-full overflow-hidden rounded-full" style={{ width: `${width}%` }}>
        <div className="h-full bg-accent" style={{ width: `${100 - free}%` }} />
        <div className="h-full bg-warn/70" style={{ width: `${free}%` }} />
      </div>
    </div>
  )
}

/** `sbx df` as bars per type and per sandbox, with the raw text one click away. */
function UsageChart({ text, sandboxes }: { text: string; sandboxes: StorageSandbox[] }) {
  const { t } = useI18n()
  const rows = parseDf(text)
  const max = Math.max(0, ...rows.map((r) => r.size ?? 0))
  const sized = sandboxes.filter((s) => s.size !== null).sort((a, b) => (b.size ?? 0) - (a.size ?? 0))
  const maxSandbox = Math.max(0, ...sized.map((s) => s.size ?? 0))
  if (rows.length === 0) return <pre className="selectable p-4 font-mono text-[12px] leading-relaxed">{text}</pre>
  return (
    <div className="p-4">
      <ul className="space-y-3">
        {rows.map((r) => {
          const key = ROW_LABELS[r.type.toLowerCase()]
          return (
            <li key={r.type}>
              <div className="mb-1 flex items-baseline gap-2 text-[13px]">
                <span className="font-medium">{key ? t(key) : r.type}</span>
                <span className="text-[12px] text-muted">{t('storage.counts', { total: r.total, active: r.active })}</span>
                <span className="flex-1" />
                {r.size === null ? (
                  <span className="text-[12px] text-muted">{t('storage.unknown')}</span>
                ) : (
                  <span className="font-mono text-[12.5px]">{formatBytes(r.size)}</span>
                )}
              </div>
              {r.size === null ? (
                <div className="text-[11.5px] text-muted">{t('storage.notMeasuredHint')}</div>
              ) : (
                <Bar value={r.size} reclaimable={r.reclaimable} max={max} />
              )}
              {r.reclaimable ? (
                <div className="mt-0.5 text-[11.5px] text-muted">
                  {t('storage.reclaimable', {
                    size: formatBytes(r.reclaimable),
                    percent: r.reclaimablePercent ?? Math.round((r.reclaimable / (r.size || 1)) * 100)
                  })}
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
      <div className="mt-3 flex items-center gap-4 text-[11.5px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-accent" /> {t('storage.legendUsed')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-warn/70" /> {t('storage.legendFree')}
        </span>
      </div>
      {sized.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <div className="mb-0.5 text-[13px] font-semibold">{t('storage.perSandbox')}</div>
          <div className="mb-3 text-[12px] text-muted">{t('storage.perSandboxHint')}</div>
          <ul className="space-y-2.5">
            {sized.map((s) => (
              <li key={s.name}>
                <div className="mb-1 flex items-baseline gap-2 text-[13px]">
                  <span className="font-medium">{s.name}</span>
                  {s.state && (
                    <span className="text-[12px] text-muted">
                      {s.state === 'running' ? t('status.running') : s.state === 'stopped' ? t('status.stopped') : s.state}
                    </span>
                  )}
                  <span className="flex-1" />
                  <span className="font-mono text-[12.5px]">{formatBytes(s.size ?? 0)}</span>
                </div>
                <Bar value={s.size} max={maxSandbox} />
              </li>
            ))}
          </ul>
        </div>
      )}
      <details className="mt-4 text-[12px]">
        <summary className="cursor-pointer text-muted hover:text-fg">{t('storage.raw')}</summary>
        <pre className="selectable mt-2 overflow-auto font-mono text-[12px] leading-relaxed">{text}</pre>
      </details>
    </div>
  )
}

/** Stopped sandboxes to delete in one go. Nothing is preselected: each one is a deliberate choice. */
function Cleanup({ stopped }: { stopped: Sandbox[] }) {
  const { act, refresh, toast } = useStore()
  const dialogs = useDialogs()
  const { t } = useI18n()
  const [picked, setPicked] = useState<string[]>([])
  const [running, setRunning] = useState(false)
  const chosen = picked.filter((n) => stopped.some((s) => s.name === n))

  const run = async () => {
    setRunning(true)
    const failed: string[] = []
    try {
      for (const name of chosen) {
        const r = await act(`sb:${name}`, t('delete.label', { name }), () => api.remove(name), t('delete.ok', { name }))
        if (!r.ok) failed.push(`${name}: ${resultText(r)}`)
      }
      if (failed.length) toast({ tone: 'bad', title: t('storage.cleanupFailed'), body: failed.join('\n') })
      setPicked([])
    } finally {
      setRunning(false)
      void refresh(false)
    }
  }

  return (
    <Card className="p-4">
      <div className="mb-3 text-[13px] text-muted">{t('storage.cleanupHint')}</div>
      {stopped.length === 0 ? (
        <div className="text-[13px] text-muted">{t('storage.noStopped')}</div>
      ) : (
        <>
          <ul className="mb-3 divide-y divide-line rounded-lg border border-line">
            {stopped.map((s) => (
              <li key={s.name}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-[13px] hover:bg-surface-2/60">
                  <input
                    type="checkbox"
                    className="accent-[var(--accent)]"
                    checked={picked.includes(s.name)}
                    onChange={(e) => setPicked((p) => (e.target.checked ? [...p, s.name] : p.filter((x) => x !== s.name)))}
                  />
                  <span className="font-medium">{s.name}</span>
                  <span className="text-muted">{t('card.used', { when: fmtRelative(s.last_used_at) })}</span>
                </label>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2">
            <Button
              variant="danger"
              icon={<Trash2 className="size-4" />}
              disabled={chosen.length === 0 || running}
              busy={running}
              onClick={() =>
                dialogs.open({
                  kind: 'confirm',
                  title: t('storage.cleanupTitle', { count: chosen.length }),
                  danger: true,
                  confirmLabel: t('storage.cleanupConfirm', { count: chosen.length }),
                  typed: chosen.length === 1 ? chosen[0] : String(chosen.length),
                  body: (
                    <div className="space-y-3 text-[13px]">
                      <Callout tone="bad">
                        <Rich text={t('storage.cleanupWarn')} />
                      </Callout>
                      <ul className="list-disc pl-5 font-mono text-[12.5px]">
                        {chosen.map((n) => (
                          <li key={n}>{n}</li>
                        ))}
                      </ul>
                      {chosen.length > 1 && <div className="text-muted">{t('storage.typeCount', { count: chosen.length })}</div>}
                    </div>
                  ),
                  onConfirm: () => void run()
                })
              }
            >
              {t('storage.cleanupButton', { count: chosen.length })}
            </Button>
            {stopped.length > 1 && (
              <Button size="sm" variant="ghost" onClick={() => setPicked(chosen.length === stopped.length ? [] : stopped.map((s) => s.name))}>
                {chosen.length === stopped.length ? t('storage.selectNone') : t('storage.selectAll')}
              </Button>
            )}
          </div>
        </>
      )}
    </Card>
  )
}

function Volumes() {
  const { act } = useStore()
  const dialogs = useDialogs()
  const { t } = useI18n()
  const { data, loading, reload } = useLoader(() => api.volumes(), [])
  return (
    <div>
      <SectionTitle
        right={
          <IconButton title={t('common.reload')} onClick={() => void reload()}>
            <RefreshCw className={cx('size-4', loading && 'animate-spin')} />
          </IconButton>
        }
      >
        {t('storage.volumes')}
      </SectionTitle>
      <Card className="p-4">
        <div className="mb-3 text-[13px] text-muted">{t('storage.volumesHint')}</div>
        {!data ? (
          <Spinner />
        ) : !data.ok ? (
          <div className="text-[13px] text-bad">{data.error}</div>
        ) : data.volumes.length === 0 ? (
          <div className="text-[13px] text-muted">{t('storage.noVolumes')}</div>
        ) : (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {data.volumes.map((vol) => (
              <li key={vol.name} className="flex items-center gap-3 px-3 py-2 text-[13px]">
                <Database className="size-4 shrink-0 text-muted" />
                <span className="selectable font-mono text-[12.5px]">{vol.name}</span>
                <span className="min-w-0 flex-1 truncate text-muted">{vol.detail}</span>
                <IconButton
                  title={t('storage.volumeRemove')}
                  onClick={() =>
                    dialogs.open({
                      kind: 'confirm',
                      title: t('storage.volumeRemoveTitle'),
                      danger: true,
                      typed: vol.name,
                      confirmLabel: t('storage.volumeRemove'),
                      body: <Rich text={t('storage.volumeRemoveBody', { name: vol.name })} />,
                      onConfirm: () => void act(`vol:${vol.name}`, t('storage.volumeRemove'), () => api.volumeRemove(vol.name)).then(() => reload())
                    })
                  }
                >
                  <Trash2 className="size-4" />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

export function StoragePage() {
  const { sandboxes } = useStore()
  const { t } = useI18n()
  const { data, loading, reload } = useLoader(() => api.storage(), [])
  const { has: isProtected } = useProtected()
  const stoppedAll = sandboxes.filter((s) => s.status !== 'running')
  // Protected sandboxes are never offered for cleanup.
  const stopped = stoppedAll.filter((s) => !isProtected(s.name))
  const hidden = stoppedAll.length - stopped.length
  return (
    <div className="h-full overflow-auto [scrollbar-gutter:stable]">
      <div className="page-x space-y-6 py-5">
        <div>
          <h1 className="text-[22px] font-semibold">{t('storage.title')}</h1>
          <div className="text-[12.5px] text-muted">{t('storage.subtitle')}</div>
        </div>
        <div>
          <SectionTitle
            right={
              <IconButton title={t('common.reload')} onClick={() => void reload()}>
                <RefreshCw className={cx('size-4', loading && 'animate-spin')} />
              </IconButton>
            }
          >
            {t('storage.usage')}
          </SectionTitle>
          <Card className="overflow-auto">
            {!data ? (
              <div className="flex items-center gap-2 p-4 text-muted">
                <Spinner /> sbx df …
              </div>
            ) : !data.ok ? (
              <div className="p-4 text-[13px] text-bad">{data.error}</div>
            ) : (
              <UsageChart text={data.text} sandboxes={data.sandboxes ?? []} />
            )}
          </Card>
        </div>
        <div>
          <SectionTitle>
            <span className="inline-flex items-center gap-1.5">
              <HardDrive className="size-3.5" /> {t('storage.cleanup')}
            </span>
          </SectionTitle>
          <Cleanup stopped={stopped} />
          {hidden > 0 && <div className="mt-2 text-[12.5px] text-muted">{t('storage.protectedHidden', { count: hidden })}</div>}
        </div>
        <Volumes />
      </div>
    </div>
  )
}
