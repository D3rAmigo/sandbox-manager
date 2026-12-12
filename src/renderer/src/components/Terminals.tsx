import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import { Terminal } from '@xterm/xterm'
import { SquareTerminal, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { t as translate, useI18n } from '../i18n'
import { type TermTab, useStore } from '../store'
import { api } from '../util'
import { cx, Empty } from './ui'

// Output that arrives before a tab's xterm is mounted is buffered here.
const pending = new Map<string, string[]>()
const writers = new Map<string, (d: string) => void>()
// Tabs that were closed: late output for them is dropped instead of piling up in pending.
const closed = new Set<string>()
api.onTermData((id, data) => {
  const w = writers.get(id)
  if (w) w(data)
  else if (!closed.has(id)) pending.set(id, [...(pending.get(id) ?? []), data])
})

function TermView({ tab, active }: { tab: TermTab; active: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const termRef = useRef<Terminal | null>(null)
  const fitRef = useRef<FitAddon | null>(null)

  useEffect(() => {
    const term = new Terminal({
      fontFamily: '"Cascadia Mono", "Cascadia Code", Consolas, monospace',
      fontSize: 13,
      lineHeight: 1.15,
      cursorBlink: true,
      allowProposedApi: true,
      // Hyperlinks a program in the sandbox sets (OSC 8) go through the same https-only check as plain links.
      linkHandler: { activate: (_e, uri) => api.openExternal(uri), allowNonHttpProtocols: false },
      scrollback: 10000,
      theme: {
        background: '#121215',
        foreground: '#e6e6e6',
        cursor: '#4cc2ff',
        selectionBackground: '#4cc2ff55',
        black: '#1e1e22',
        brightBlack: '#6b6b75'
      }
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    // Links (e.g. the Docker sign-in URL from sbx login) open in the default browser.
    term.loadAddon(new WebLinksAddon((_e, uri) => api.openExternal(uri)))
    term.open(host.current!)
    termRef.current = term
    fitRef.current = fit

    // Ctrl+Shift+C / Ctrl+Shift+V for copy and paste; Ctrl+C stays SIGINT.
    term.attachCustomKeyEventHandler((e) => {
      if (e.type === 'keydown' && e.ctrlKey && e.shiftKey && e.code === 'KeyC') {
        const sel = term.getSelection()
        if (sel) void navigator.clipboard.writeText(sel)
        return false
      }
      if (e.type === 'keydown' && e.ctrlKey && e.shiftKey && e.code === 'KeyV') {
        void navigator.clipboard.readText().then((t) => api.termWrite(tab.id, t))
        return false
      }
      return true
    })
    term.onData((d) => api.termWrite(tab.id, d))
    term.onResize(({ cols, rows }) => api.termResize(tab.id, cols, rows))

    writers.set(tab.id, (d) => term.write(d))
    for (const d of pending.get(tab.id) ?? []) term.write(d)
    pending.delete(tab.id)

    const ro = new ResizeObserver(() => {
      if (host.current && host.current.offsetWidth > 0) {
        try {
          fit.fit()
        } catch {
          /* not visible */
        }
      }
    })
    ro.observe(host.current!)
    return () => {
      ro.disconnect()
      writers.delete(tab.id)
      pending.delete(tab.id)
      closed.add(tab.id)
      term.dispose()
    }
  }, [tab.id])

  useEffect(() => {
    if (tab.exited !== undefined) termRef.current?.write(`\r\n\x1b[90m${translate('term.exited', { code: tab.exited })}\x1b[0m\r\n`)
  }, [tab.exited])

  useEffect(() => {
    if (active) {
      // setTimeout instead of requestAnimationFrame: rAF does not run while the window is in the background.
      const t = setTimeout(() => {
        try {
          fitRef.current?.fit()
        } catch {
          /* ignore */
        }
        termRef.current?.focus()
      }, 0)
      return () => clearTimeout(t)
    }
  }, [active])

  return <div ref={host} className={cx('absolute inset-0', !active && 'invisible')} />
}

/** Always mounted, so terminals keep their state while other pages are shown. */
export function Terminals({ visible }: { visible: boolean }) {
  const { terms, activeTerm, setActiveTerm, closeTerminal } = useStore()
  const { t } = useI18n()
  return (
    <div className={cx('flex h-full flex-col', !visible && 'hidden')}>
      <div className="flex items-end gap-1 overflow-x-auto border-b border-line px-3 pt-3" role="tablist">
        {terms.map((tab) => (
          <div
            key={tab.id}
            role="tab"
            tabIndex={0}
            aria-selected={tab.id === activeTerm}
            onClick={() => setActiveTerm(tab.id)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setActiveTerm(tab.id)}
            onMouseDown={(e) => e.button === 1 && closeTerminal(tab.id)}
            className={cx(
              'group flex h-9 max-w-64 shrink-0 cursor-pointer items-center gap-2 rounded-t-lg border border-b-0 px-3 text-[12.5px] transition-colors',
              tab.id === activeTerm ? 'border-line bg-[var(--term-bg)] text-[#e6e6e6]' : 'border-transparent text-muted hover:bg-surface-2 hover:text-fg'
            )}
          >
            <span className={cx('size-1.5 shrink-0 rounded-full', tab.exited === undefined ? 'bg-ok' : 'bg-muted')} />
            <span className="truncate">{tab.title}</span>
            <button
              type="button"
              title={t('term.closeTab')}
              onClick={(e) => {
                e.stopPropagation()
                closeTerminal(tab.id)
              }}
              className="ml-1 rounded p-0.5 opacity-60 hover:bg-white/10 hover:opacity-100"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
      </div>
      <div className="relative min-h-0 flex-1 bg-[var(--term-bg)]">
        {terms.length === 0 ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <Empty icon={<SquareTerminal className="size-10" />} title={t('term.empty')}>
              {t('term.emptyHint')}
            </Empty>
          </div>
        ) : (
          terms.map((tab) => <TermView key={tab.id} tab={tab} active={visible && tab.id === activeTerm} />)
        )}
      </div>
    </div>
  )
}
