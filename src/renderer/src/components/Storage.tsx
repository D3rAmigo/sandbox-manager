import type { Sandbox } from '@shared/types'
import { Database, HardDrive, RefreshCw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Rich, useI18n } from '../i18n'
import { useStore } from '../store'
import { api, fmtRelative, resultText } from '../util'
import { useDialogs } from './dialogs'
import { useLoader } from './Network'
import { Button, Callout, Card, cx, IconButton, SectionTitle, Spinner } from './ui'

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
  const stopped = sandboxes.filter((s) => s.status !== 'running')
  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto max-w-5xl space-y-6 px-6 py-5">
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
              <pre className="selectable p-4 font-mono text-[12px] leading-relaxed">{data.text}</pre>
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
        </div>
        <Volumes />
      </div>
    </div>
  )
}
