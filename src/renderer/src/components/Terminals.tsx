import { FitAddon } from '@xterm/addon-fit'
import { SearchAddon } from '@xterm/addon-search'
import { WebLinksAddon } from '@xterm/addon-web-links'
import { Terminal } from '@xterm/xterm'
import { ArrowDown, ArrowUp, Columns2, History, Search, SquareTerminal, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { t as translate, useI18n } from '../i18n'
import { type TermTab, useStore } from '../store'
import { api } from '../util'
import { Button, cx, Empty, IconButton } from './ui'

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

const SEARCH_OPTS = {
  decorations: { matchOverviewRuler: '#4cc2ff', activeMatchColorOverviewRuler: '#ffb224', matchBackground: '#4cc2ff44', activeMatchBackground: '#ffb22488' }
}

function TermView({ tab, slot }: { tab: TermTab; slot: 'full' | 'left' | 'right' | 'hidden' }) {
  const { termAttention } = useStore()
  const { t } = useI18n()
  const host = useRef<HTMLDivElement>(null)
  const termRef = useRef<Terminal | null>(null)
  const fitRef = useRef<FitAddon | null>(null)
  const searchRef = useRef<SearchAddon | null>(null)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<{ index: number; count: number } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const attention = useRef(termAttention)
  attention.current = termAttention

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
    const search = new SearchAddon()
    term.loadAddon(fit)
    term.loadAddon(search)
    // Links (e.g. the Docker sign-in URL from sbx login) open in the default browser.
    term.loadAddon(new WebLinksAddon((_e, uri) => api.openExternal(uri)))
    term.open(host.current!)
    termRef.current = term
    fitRef.current = fit
    searchRef.current = search
    search.onDidChangeResults((r) => setHits(r.resultCount > 0 ? { index: r.resultIndex, count: r.resultCount } : { index: -1, count: 0 }))

    // Agents ask for attention with the bell or with a desktop notification escape (OSC 9 / OSC 777).
    term.onBell(() => attention.current(tab.id))
    term.parser.registerOscHandler(9, (data) => {
      // OSC 9;4 is a progress report (ConEmu), not a message.
      if (!/^\d;/.test(data)) attention.current(tab.id, data.slice(0, 200))
      return true
    })
    term.parser.registerOscHandler(777, (data) => {
      const [kind, title, body] = data.split(';')
      if (kind === 'notify') attention.current(tab.id, [title, body].filter(Boolean).join(': ').slice(0, 200))
      return true
    })

    // Ctrl+Shift+C / Ctrl+Shift+V for copy and paste; Ctrl+C stays SIGINT. Ctrl+F searches.
    term.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown') return true
      if (e.ctrlKey && e.shiftKey && e.code === 'KeyC') {
        const sel = term.getSelection()
        if (sel) void navigator.clipboard.writeText(sel)
        return false
      }
      if (e.ctrlKey && e.shiftKey && e.code === 'KeyV') {
        void navigator.clipboard.readText().then((t) => api.termWrite(tab.id, t))
        return false
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.code === 'KeyF') {
        setSearching(true)
        setTimeout(() => inputRef.current?.select(), 0)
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

  const visible = slot !== 'hidden'
  useEffect(() => {
    if (!visible) return
    // setTimeout instead of requestAnimationFrame: rAF does not run while the window is in the background.
    const tm = setTimeout(() => {
      try {
        fitRef.current?.fit()
      } catch {
        /* ignore */
      }
      if (slot !== 'right') termRef.current?.focus()
    }, 0)
    return () => clearTimeout(tm)
  }, [visible, slot])

  const find = (dir: 'next' | 'prev', q = query) => {
    if (!q) {
      searchRef.current?.clearDecorations()
      setHits(null)
      return
    }
    if (dir === 'next') searchRef.current?.findNext(q, { ...SEARCH_OPTS, incremental: true })
    else searchRef.current?.findPrevious(q, SEARCH_OPTS)
  }
  const closeSearch = () => {
    setSearching(false)
    searchRef.current?.clearDecorations()
    setHits(null)
    termRef.current?.focus()
  }

  return (
    <div
      className={cx(
        'absolute top-0 bottom-0',
        slot === 'full' && 'left-0 right-0',
        slot === 'left' && 'left-0 right-1/2 border-r border-line',
        slot === 'right' && 'left-1/2 right-0',
        slot === 'hidden' && 'invisible left-0 right-0'
      )}
    >
      <div ref={host} className="absolute inset-0" />
      {searching && visible && (
        <div className="absolute top-2 right-4 z-10 flex items-center gap-1 rounded-lg border border-line-strong bg-surface p-1 shadow-xl">
          <Search className="ml-1 size-3.5 text-muted" />
          <input
            ref={inputRef}
            value={query}
            placeholder={t('term.search')}
            aria-label={t('term.search')}
            className="w-48 bg-transparent px-1 py-0.5 text-[12.5px] outline-none"
            onChange={(e) => {
              setQuery(e.target.value)
              find('next', e.target.value)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') find(e.shiftKey ? 'prev' : 'next')
              if (e.key === 'Escape') {
                e.stopPropagation()
                closeSearch()
              }
            }}
          />
          <span className="min-w-12 text-center text-[11.5px] text-muted">
            {hits ? (hits.count ? `${hits.index + 1}/${hits.count}` : t('term.noHits')) : ''}
          </span>
          <IconButton title={t('term.searchPrev')} onClick={() => find('prev')}>
            <ArrowUp className="size-3.5" />
          </IconButton>
          <IconButton title={t('term.searchNext')} onClick={() => find('next')}>
            <ArrowDown className="size-3.5" />
          </IconButton>
          <IconButton title={t('common.close')} onClick={closeSearch}>
            <X className="size-3.5" />
          </IconButton>
        </div>
      )}
    </div>
  )
}

/** Always mounted, so terminals keep their state while other pages are shown. */
export function Terminals({ visible }: { visible: boolean }) {
  const { terms, activeTerm, setActiveTerm, closeTerminal, splitTerm, setSplitTerm, savedTerms, restoreTerminals } = useStore()
  const { t } = useI18n()
  const split = splitTerm && terms.some((x) => x.id === splitTerm) && splitTerm !== activeTerm ? splitTerm : null

  // Looking at a tab that asked for attention clears its marker.
  const activeNeedsClear = visible && !!activeTerm && terms.some((x) => x.id === activeTerm && x.attention)
  useEffect(() => {
    if (activeNeedsClear && activeTerm) setActiveTerm(activeTerm)
  }, [activeNeedsClear, activeTerm, setActiveTerm])

  const toggleSplit = () => {
    if (split) return setSplitTerm(null)
    const other = terms.find((x) => x.id !== activeTerm)
    if (other) setSplitTerm(other.id)
  }

  const slotOf = (id: string): 'full' | 'left' | 'right' | 'hidden' => {
    if (!visible) return 'hidden'
    if (id === activeTerm) return split ? 'left' : 'full'
    if (id === split) return 'right'
    return 'hidden'
  }

  return (
    <div className={cx('flex h-full flex-col', !visible && 'hidden')}>
      <div className="flex items-end gap-1 border-b border-line px-3 pt-3">
        <div className="flex min-w-0 flex-1 items-end gap-1 overflow-x-auto" role="tablist">
          {terms.map((tab) => {
            const shown = tab.id === activeTerm || tab.id === split
            return (
              <div
                key={tab.id}
                role="tab"
                tabIndex={0}
                aria-selected={tab.id === activeTerm}
                onClick={(e) => ((e.ctrlKey || e.metaKey) && terms.length > 1 ? setSplitTerm(tab.id === activeTerm ? null : tab.id) : setActiveTerm(tab.id))}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setActiveTerm(tab.id)}
                onMouseDown={(e) => e.button === 1 && closeTerminal(tab.id)}
                title={t('term.tabHint')}
                className={cx(
                  'group flex h-9 max-w-64 shrink-0 cursor-pointer items-center gap-2 rounded-t-lg border border-b-0 px-3 text-[12.5px] transition-colors',
                  shown ? 'border-line bg-[var(--term-bg)] text-[#e6e6e6]' : 'border-transparent text-muted hover:bg-surface-2 hover:text-fg'
                )}
              >
                <span
                  className={cx('size-1.5 shrink-0 rounded-full', tab.attention ? 'animate-pulse bg-warn' : tab.exited === undefined ? 'bg-ok' : 'bg-muted')}
                />
                <span className="truncate">{tab.title}</span>
                {tab.id === split && <Columns2 className="size-3 shrink-0 opacity-70" />}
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
            )
          })}
        </div>
        {terms.length > 1 && (
          <IconButton title={split ? t('term.unsplit') : t('term.split')} className="mb-1" onClick={toggleSplit}>
            <Columns2 className={cx('size-4', split && 'text-accent')} />
          </IconButton>
        )}
      </div>
      <div className="relative min-h-0 flex-1 bg-[var(--term-bg)]">
        {terms.length === 0 ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <Empty icon={<SquareTerminal className="size-10" />} title={t('term.empty')}>
              <div>{t('term.emptyHint')}</div>
              {savedTerms.length > 0 && (
                <div className="mt-4">
                  <Button variant="primary" icon={<History className="size-4" />} onClick={() => void restoreTerminals()}>
                    {t('term.restore', { count: savedTerms.length })}
                  </Button>
                  <div className="mt-2 text-[12px] text-muted">
                    {savedTerms
                      .map((s) => s.sandbox)
                      .filter((v, i, a) => a.indexOf(v) === i)
                      .join(', ')}
                  </div>
                </div>
              )}
            </Empty>
          </div>
        ) : (
          terms.map((tab) => <TermView key={tab.id} tab={tab} slot={slotOf(tab.id)} />)
        )}
      </div>
    </div>
  )
}
