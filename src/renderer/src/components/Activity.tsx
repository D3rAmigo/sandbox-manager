import type { ActivityEntry } from '@shared/types'
import { ChevronRight, Copy, History, Search, SquareTerminal, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useI18n } from '../i18n'
import { useStore } from '../store'
import { api, fmtTime } from '../util'
import { Badge, Button, Card, cx, Empty, inputCls, Segmented } from './ui'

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

/** The command line as one would type it. */
function commandOf(e: ActivityEntry): string {
  const prefix = /[\\/]/.test(e.args[0] ?? '') ? '' : 'sbx '
  return (
    prefix +
    e.args
      .filter((a) => a !== '--no-input')
      .map((a) => (/[\s"]/.test(a) ? JSON.stringify(a) : a))
      .join(' ')
  )
}

const failed = (e: ActivityEntry) => !e.running && e.code !== 0

function Entry({ e }: { e: ActivityEntry }) {
  const { t } = useI18n()
  const { toast } = useStore()
  const [open, setOpen] = useState(false)
  const cmd = commandOf(e)
  const tone = e.running ? 'accent' : e.code === 0 ? 'ok' : 'bad'
  return (
    <div className={cx('border-b border-line border-l-2 last:border-b-0', failed(e) ? 'border-l-bad bg-bad/5' : 'border-l-transparent')}>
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
        <span className="w-16 shrink-0 text-right text-[11.5px] text-muted">{e.running ? t('activity.running') : t('activity.ms', { n: e.durationMs })}</span>
        <Badge tone={tone} className="w-[70px] justify-center">
          {e.running ? t('activity.active') : t('activity.exit', { code: e.code ?? '–' })}
        </Badge>
      </button>
      {open && (
        <div className="space-y-2 px-10 pb-3">
          <div className="flex items-start gap-2">
            <pre className="selectable min-w-0 flex-1 rounded bg-surface-2 px-2 py-1 font-mono text-[11.5px] whitespace-pre-wrap break-all">{cmd}</pre>
            <Button
              size="sm"
              icon={<Copy className="size-3.5" />}
              onClick={() => {
                void navigator.clipboard.writeText(cmd)
                toast({ tone: 'info', title: t('activity.copied') })
              }}
            >
              {t('activity.copyCommand')}
            </Button>
          </div>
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
  const { toast } = useStore()
  const [showBg, setShowBg] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'errors'>('all')
  const visible = entries.filter((e) => showBg || !e.background)
  const q = query.trim().toLowerCase()
  const shown = visible
    .filter((e) => filter === 'all' || failed(e))
    .filter((e) => !q || `${commandOf(e)}\n${e.stdout}\n${e.stderr}`.toLowerCase().includes(q))
    .reverse()
  // The list as plain text, to paste into a bug report or a file.
  const copyAll = () => {
    const text = shown
      .map((e) => {
        const head = `[${fmtTime(e.ts)}] ${commandOf(e)}  (${e.running ? t('activity.running') : t('activity.exit', { code: e.code ?? '–' })}, ${t('activity.ms', { n: e.durationMs })})`
        return [head, e.stdout.trim(), e.stderr.trim()].filter(Boolean).join('\n')
      })
      .join('\n\n')
    void navigator.clipboard.writeText(text)
    toast({ tone: 'info', title: t('activity.copiedAll', { count: shown.length }) })
  }
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 page-x pb-4 pt-5">
        <div className="flex-1">
          <h1 className="text-[22px] font-semibold">{t('activity.title')}</h1>
          <div className="text-[12.5px] text-muted">{t('activity.subtitle')}</div>
        </div>
        <label className="flex items-center gap-2 text-[13px] text-muted">
          <input type="checkbox" checked={showBg} onChange={(e) => setShowBg(e.target.checked)} />
          {t('activity.showBg')}
        </label>
        <Button icon={<Copy className="size-4" />} disabled={shown.length === 0} onClick={copyAll}>
          {t('activity.copyAll')}
        </Button>
        <Button icon={<Trash2 className="size-4" />} onClick={clear}>
          {t('activity.clear')}
        </Button>
      </div>
      <div className="flex items-center gap-3 page-x pb-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-muted" />
          <input
            className={`${inputCls} pl-8`}
            placeholder={t('activity.search')}
            aria-label={t('activity.search')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: t('activity.filterAll') },
            { value: 'errors', label: t('activity.filterErrors') }
          ]}
        />
        <span className="text-[12px] text-muted">{t('activity.count', { shown: shown.length, total: visible.length })}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-auto page-x pb-6">
        {shown.length === 0 ? (
          <Empty icon={<History className="size-10" />} title={visible.length === 0 ? t('activity.empty') : t('activity.noMatches')} />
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
