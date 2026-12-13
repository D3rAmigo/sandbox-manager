import { type Notices, sourceUrl } from '@shared/notices'
import { ExternalLink, FileText, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useI18n } from '../i18n'
import { api } from '../util'
import { Button, cx, Dialog, inputCls, Spinner } from './ui'

/** Key of the app's own license in the list; package ids always contain an @version. */
export const OWN_LICENSE = 'app'

/** Shows the app's MIT license and the license of every shipped third-party package, inside the app. */
export function LicensesDialog({ initial, onClose }: { initial: string; onClose: () => void }) {
  const { t } = useI18n()
  const [notices, setNotices] = useState<Notices | null>(null)
  const [selected, setSelected] = useState(initial)
  const [q, setQ] = useState('')
  useEffect(() => {
    void api.notices().then((n) => {
      setNotices(n)
      if (initial !== OWN_LICENSE && n.entries.length && !n.entries.some((e) => e.id === initial)) setSelected(n.entries[0].id)
    })
  }, [initial])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const all = notices?.entries ?? []
    return needle ? all.filter((e) => e.id.toLowerCase().includes(needle) || e.license.toLowerCase().includes(needle)) : all
  }, [notices, q])

  const entry = notices?.entries.find((e) => e.id === selected)
  const text = selected === OWN_LICENSE ? notices?.app : entry?.text
  const link = entry ? sourceUrl(entry.source) : null

  const item = (key: string, title: string, sub: string) => (
    <button
      key={key}
      type="button"
      onClick={() => setSelected(key)}
      aria-current={selected === key}
      className={cx('w-full rounded-md px-2.5 py-1.5 text-left transition-colors', selected === key ? 'bg-accent/15 text-fg' : 'text-fg/90 hover:bg-surface-2')}
    >
      <div className="truncate text-[12.5px] font-medium">{title}</div>
      <div className="truncate text-[11.5px] text-muted">{sub}</div>
    </button>
  )

  return (
    <Dialog
      title={t('licenses.title')}
      icon={<FileText className="size-4 text-accent" />}
      onClose={onClose}
      width="max-w-5xl"
      footer={<Button onClick={onClose}>{t('common.close')}</Button>}
    >
      {!notices ? (
        <div className="flex h-[60vh] items-center justify-center">
          <Spinner />
        </div>
      ) : (
        <div className="flex h-[62vh] gap-4">
          <div className="flex w-64 shrink-0 flex-col gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-muted" />
              <input
                className={`${inputCls} w-full pl-8`}
                placeholder={t('licenses.search')}
                aria-label={t('licenses.search')}
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <div className="min-h-0 flex-1 space-y-0.5 overflow-auto pr-1">
              {!q && item(OWN_LICENSE, t('app.name'), t('licenses.own'))}
              {!q && notices.entries.length > 0 && (
                <div className="px-2.5 pt-3 pb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
                  {t('licenses.thirdParty', { count: notices.entries.length })}
                </div>
              )}
              {filtered.map((e) => item(e.id, e.id, e.license))}
              {q && filtered.length === 0 && <div className="px-2.5 py-2 text-[12.5px] text-muted">{t('licenses.none')}</div>}
              {!q && notices.entries.length === 0 && <div className="px-2.5 py-2 text-[12.5px] text-muted">{t('settings.noticesMissing')}</div>}
            </div>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex min-h-7 items-center gap-2">
              <div className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{selected === OWN_LICENSE ? t('app.name') : selected}</div>
              {entry && <span className="shrink-0 rounded bg-surface-2 px-1.5 py-0.5 text-[11.5px] text-muted">{entry.license}</span>}
              {link && (
                <Button size="sm" variant="ghost" icon={<ExternalLink className="size-3.5" />} onClick={() => api.openExternal(link)}>
                  {t('licenses.source')}
                </Button>
              )}
            </div>
            <pre className="selectable min-h-0 flex-1 overflow-auto rounded-lg border border-line bg-surface-2/50 p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap">
              {text || t('licenses.noText')}
            </pre>
          </div>
        </div>
      )}
    </Dialog>
  )
}
