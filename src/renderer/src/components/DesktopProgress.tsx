import type { DesktopProgress } from '@shared/types'
import { Monitor } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useI18n } from '../i18n'
import { api } from '../util'

/**
 * A progress bar while a desktop sandbox starts. sbx reports nothing between its steps, so the main process
 * tells where a step begins and ends, and the bar creeps towards the end of the current step by itself.
 */
export function DesktopProgressCard() {
  const { t } = useI18n()
  const [p, setP] = useState<DesktopProgress | null>(null)
  const [shown, setShown] = useState(0)

  useEffect(
    () =>
      api.onDesktopProgress((n) => {
        if (n.phase === 'failed') return setP(null) // the error itself comes as a message
        setP(n)
        if (n.phase === 'sandbox') setShown(n.percent)
        else if (n.phase === 'done') {
          setShown(100)
          setTimeout(() => setP((cur) => (cur?.phase === 'done' ? null : cur)), 1200)
        } else setShown((s) => Math.max(s, n.percent))
      }),
    []
  )

  // Creeps towards the end of the running step and never reaches it, so the bar never claims more than is known.
  useEffect(() => {
    if (!p || p.phase === 'done') return
    const id = setInterval(() => setShown((s) => s + Math.max(0, p.to - 2 - s) * 0.07), 300)
    return () => clearInterval(id)
  }, [p])

  if (!p) return null
  const percent = Math.min(100, Math.round(shown))
  return (
    <div
      className="fixed bottom-4 left-1/2 z-50 w-[360px] -translate-x-1/2 rounded-xl border border-line-strong bg-surface p-3.5 shadow-2xl anim-pop"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-2 text-[13px] font-medium">
        <Monitor className="size-4 text-accent" />
        <span className="min-w-0 flex-1 truncate">{t('desktop.progress.title', { name: p.name })}</span>
        <span className="font-mono text-[12px] text-muted">{percent} %</span>
      </div>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${percent}%` }} />
      </div>
      <div className="mt-1.5 text-[12px] text-muted">{t(`desktop.progress.${p.phase === 'failed' ? 'sandbox' : p.phase}` as 'desktop.progress.sandbox')}</div>
    </div>
  )
}
