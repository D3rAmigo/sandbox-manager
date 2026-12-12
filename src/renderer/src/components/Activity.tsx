import type { ActivityEntry } from '@shared/types'
import { ChevronRight, History, SquareTerminal, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useI18n } from '../i18n'
import { api, fmtTime } from '../util'
import { Badge, Button, Card, cx, Empty } from './ui'

function useActivity(): [ActivityEntry[], () => void] {
  const [entries, setEntries] = useState<ActivityEntry[]>([])
  useEffect(() => {
    void api.activity().then(setEntries)
    return api.onActivity((e) =>
      setEntries((list) => {
        const i = list.findIndex((x) => x.id === e.id)
        if (i >= 0) {
          const n = list.slice()
          n[i] = e
          return n
        }
        const n = [...list, e]
        return n.length > 400 ? n.slice(-400) : n
      })
    )
  }, [])
  return [
    entries,
    () => {
      void api.clearActivity()
      setEntries([])
    }
  ]
}

function Entry({ e }: { e: ActivityEntry }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const prefix = /[\\/]/.test(e.args[0] ?? '') ? '' : 'sbx '
  const cmd =
    prefix +
    e.args
      .filter((a) => a !== '--no-input')
      .map((a) => (/[\s"]/.test(a) ? JSON.stringify(a) : a))
      .join(' ')
  const tone = e.running ? 'accent' : e.code === 0 ? 'ok' : 'bad'
  return (
    <div className="border-b border-line last:border-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-2/60"
      >
        <ChevronRight className={cx('size-3.5 shrink-0 text-muted transition-transform', open && 'rotate-90')} />
        <span className="w-[68px] shrink-0 font-mono text-[11.5px] text-muted">{fmtTime(e.ts)}</span>
        {e.kind === 'terminal' && <SquareTerminal className="size-3.5 shrink-0 text-accent" />}
        <span className="min-w-0 flex-1 truncate font-mono text-[12.5px]">{cmd}</span>
        {e.background && <Badge>{t('activity.background')}</Badge>}
        <span className="w-16 shrink-0 text-right text-[11.5px] text-muted">{e.running ? t('activity.running') : `${e.durationMs} ms`}</span>
        <Badge tone={tone} className="w-[70px] justify-center">
          {e.running ? t('activity.active') : `Exit ${e.code ?? '–'}`}
        </Badge>
      </button>
      {open && (
        <div className="space-y-2 px-10 pb-3">
          <pre className="selectable rounded bg-surface-2 px-2 py-1 font-mono text-[11.5px] whitespace-pre-wrap break-all">{cmd}</pre>
          {e.stdout && (
            <div>
              <div className="mb-1 text-[11px] font-semibold uppercase text-muted">{t('activity.stdout')}</div>
              <pre className="selectable max-h-72 overflow-auto rounded bg-[var(--term-bg)] p-2 font-mono text-[11.5px] text-[#e6e6e6] whitespace-pre-wrap">
                {e.stdout}
              </pre>
            </div>
          )}
          {e.stderr && (
            <div>
              <div className="mb-1 text-[11px] font-semibold uppercase text-muted">{t('activity.stderr')}</div>
              <pre className="selectable max-h-72 overflow-auto rounded bg-[var(--term-bg)] p-2 font-mono text-[11.5px] text-[#ff9aa4] whitespace-pre-wrap">
                {e.stderr}
              </pre>
            </div>
          )}
          {!e.stdout && !e.stderr && <div className="text-[12px] text-muted">{t('common.noOutput')}</div>}
        </div>
      )}
    </div>
  )
}

export function ActivityPage() {
  const [entries, clear] = useActivity()
  const { t } = useI18n()
  const [showBg, setShowBg] = useState(false)
  const shown = entries
    .filter((e) => showBg || !e.background)
    .slice()
    .reverse()
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-6 pb-4 pt-5">
        <div className="flex-1">
          <h1 className="text-[22px] font-semibold">{t('activity.title')}</h1>
          <div className="text-[12.5px] text-muted">{t('activity.subtitle')}</div>
        </div>
        <label className="flex items-center gap-2 text-[13px] text-muted">
          <input type="checkbox" checked={showBg} onChange={(e) => setShowBg(e.target.checked)} />
          {t('activity.showBg')}
        </label>
        <Button icon={<Trash2 className="size-4" />} onClick={clear}>
          {t('activity.clear')}
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-6 pb-6">
        {shown.length === 0 ? (
          <Empty icon={<History className="size-10" />} title={t('activity.empty')} />
        ) : (
          <Card className="overflow-hidden">
            {shown.map((e) => (
              <Entry key={e.id} e={e} />
            ))}
          </Card>
        )}
      </div>
    </div>
  )
}
