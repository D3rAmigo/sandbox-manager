import { FitAddon } from '@xterm/addon-fit'
import { SearchAddon } from '@xterm/addon-search'
import { WebLinksAddon } from '@xterm/addon-web-links'
import { Terminal } from '@xterm/xterm'
import { ArrowDown, ArrowUp, ChevronsDown, ClipboardCopy, Columns2, Copy, History, Minus, Plus, Search, SquareTerminal, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { t as translate, useI18n } from '../i18n'
import { TERM_FONT, type TermTab, type TermThemeSetting, useStore } from '../store'
import { terminalText } from '../termtext'
import { api } from '../util'
import { Button, cx, Empty, IconButton } from './ui'

// Output that arrives before a tab's xterm is mounted is buffered here.
const pending = new Map<string, string[]>()
const writers = new Map<string, (d: string) => void>()
// The mounted xterm of each tab, so the toolbar can copy its output.
const live = new Map<string, Terminal>()

// Tabs that were closed: late output for them is dropped instead of piling up in pending.
const closed = new Set<string>()
api.onTermData((id, data) => {
  const w = writers.get(id)
  if (w) w(data)
  else if (!closed.has(id)) {
    const buf = pending.get(id)
    if (buf) buf.push(data)
    else pending.set(id, [data])
  }
})

const MONO = '"Cascadia Mono", "Cascadia Code", Consolas, monospace'

const DARK = {
  background: '#121215',
  foreground: '#e6e6e6',
  cursor: '#4cc2ff',
  selectionBackground: '#4cc2ff55',
  black: '#1e1e22',
  brightBlack: '#6b6b75'
}
// Darker colors for a light background, so that colored output stays readable.
const LIGHT = {
  background: '#fbfbfc',
  foreground: '#1f1f23',
  cursor: '#0067c0',
  cursorAccent: '#fbfbfc',
  selectionBackground: '#0067c038',
  black: '#1f1f23',
  red: '#c42b1c',
  green: '#0f7b0f',
  yellow: '#8a5a00',
  blue: '#0b5cad',
  magenta: '#881798',
  cyan: '#0e7c86',
  white: '#8a8a93',
  brightBlack: '#6b6b75',
  brightRed: '#d13438',
  brightGreen: '#13a10e',
  brightYellow: '#9d5d00',
  brightBlue: '#0078d4',
  brightMagenta: '#b146c2',
  brightCyan: '#1596a1',
  brightWhite: '#3b3b42'
}

/** The terminal colors for the chosen setting; 'app' follows the light or dark app theme. */
export function termColors(setting: TermThemeSetting, app: 'dark' | 'light') {
  return (setting === 'app' ? app : setting) === 'light' ? LIGHT : DARK
}

const SEARCH_OPTS = {
  decorations: { matchOverviewRuler: '#4cc2ff', activeMatchColorOverviewRuler: '#ffb224', matchBackground: '#4cc2ff44', activeMatchBackground: '#ffb22488' }
}

function TermView({ tab, slot }: { tab: TermTab; slot: 'full' | 'left' | 'right' | 'hidden' }) {
  const { termAttention, termFont, setTermFont, termTheme, resolvedTheme } = useStore()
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
  const [atBottom, setAtBottom] = useState(true)
  // The effect that creates the terminal runs once per tab; it reads the current settings through these.
  const look = useRef({ font: termFont, set: setTermFont, colors: termColors(termTheme, resolvedTheme) })
  look.current = { font: termFont, set: setTermFont, colors: termColors(termTheme, resolvedTheme) }

  useEffect(() => {
    const term = new Terminal({
      fontFamily: MONO,
      fontSize: look.current.font,
      lineHeight: 1.15,
      cursorBlink: true,
      allowProposedApi: true,
      // Hyperlinks a program in the sandbox sets (OSC 8) go through the same https-only check as plain links.
      linkHandler: { activate: (_e, uri) => api.openExternal(uri), allowNonHttpProtocols: false },
      scrollback: 10000,
      theme: look.current.colors
    })
    const fit = new FitAddon()
    const search = new SearchAddon()
    term.loadAddon(fit)
    term.loadAddon(search)
    // Links (e.g. the Docker sign-in URL from sbx login) open in the default browser.
    term.loadAddon(new WebLinksAddon((_e, uri) => api.openExternal(uri)))
    term.open(host.current!)
    termRef.current = term
    live.set(tab.id, term)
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

    // Copy and paste: Ctrl+Shift+C / Ctrl+Shift+V always; Ctrl+C copies while text is selected and otherwise stays
    // SIGINT (like Windows Terminal); Ctrl+V pastes. Ctrl+F searches.
    term.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown') return true
      if (e.ctrlKey && !e.altKey && e.code === 'KeyC' && (e.shiftKey || term.hasSelection())) {
        const sel = term.getSelection()
        if (sel) void navigator.clipboard.writeText(sel)
        if (!e.shiftKey) term.clearSelection()
        return false
      }
      if (e.ctrlKey && !e.altKey && e.code === 'KeyV') {
        // paste() wraps the text in bracketed-paste markers when the program asked for them, like a real terminal does.
        void navigator.clipboard.readText().then((t) => term.paste(t))
        return false
      }
      // Zoom: Ctrl+Plus, Ctrl+Minus, Ctrl+0.
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const zoom =
          e.key === '+' || e.key === '='
            ? look.current.font + 1
            : e.key === '-' || e.key === '_'
              ? look.current.font - 1
              : e.key === '0'
                ? TERM_FONT.default
                : null
        if (zoom !== null) {
          look.current.set(zoom)
          return false
        }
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
    const updateBottom = () => setAtBottom(term.buffer.active.viewportY >= term.buffer.active.baseY)
    term.onScroll(updateBottom)
    term.onWriteParsed(updateBottom)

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
    // Right click, as in Windows Terminal: copies the selection, or pastes when nothing is selected.
    const el = host.current!
    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault()
      if (term.hasSelection()) {
        void navigator.clipboard.writeText(term.getSelection())
        term.clearSelection()
      } else void navigator.clipboard.readText().then((t) => term.paste(t))
    }
    el.addEventListener('contextmenu', onContextMenu)
    return () => {
      el.removeEventListener('contextmenu', onContextMenu)
      ro.disconnect()
      writers.delete(tab.id)
      live.delete(tab.id)
      pending.delete(tab.id)
      closed.add(tab.id)
      term.dispose()
    }
  }, [tab.id])

  // Font size and colors change on a live terminal.
  useEffect(() => {
    const term = termRef.current
    if (!term) return
    term.options.fontSize = termFont
    term.options.theme = termColors(termTheme, resolvedTheme)
    try {
      if (host.current && host.current.offsetWidth > 0) fitRef.current?.fit()
    } catch {
      /* not visible */
    }
  }, [termFont, termTheme, resolvedTheme])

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
      <div
        ref={host}
        className="absolute inset-0"
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) setTermFont(termFont + (e.deltaY < 0 ? 1 : -1))
        }}
      />
      {!atBottom && visible && (
        <button
          type="button"
          title={t('term.toBottom')}
          aria-label={t('term.toBottom')}
          onClick={() => termRef.current?.scrollToBottom()}
          className="absolute right-5 bottom-4 z-10 flex size-8 items-center justify-center rounded-full border border-line-strong bg-surface text-fg shadow-lg hover:bg-surface-2"
        >
          <ChevronsDown className="size-4" />
        </button>
      )}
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
  const { renameTerm, moveTerm, duplicateTerm, termFont, setTermFont, termTheme, resolvedTheme, toast } = useStore()
  const { t } = useI18n()
  const [renaming, setRenaming] = useState<string | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const colors = termColors(termTheme, resolvedTheme)
  const active = terms.find((x) => x.id === activeTerm)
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
    <div
      className={cx('flex h-full flex-col', !visible && 'hidden')}
      style={{ '--term-bg': colors.background, '--term-fg': colors.foreground } as React.CSSProperties}
    >
      <div className="flex items-end gap-1 border-b border-line px-3 pt-3">
        <div className="flex min-w-0 flex-1 items-end gap-1 overflow-x-auto" role="tablist">
          {terms.map((tab) => {
            const shown = tab.id === activeTerm || tab.id === split
            return (
              <div
                key={tab.id}
                role="tab"
                tabIndex={0}
                draggable={renaming !== tab.id}
                onDragStart={(e) => {
                  setDragging(tab.id)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                onDragOver={(e) => dragging && e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  if (dragging && dragging !== tab.id)
                    moveTerm(
                      dragging,
                      terms.findIndex((x) => x.id === tab.id)
                    )
                  setDragging(null)
                }}
                onDragEnd={() => setDragging(null)}
                onDoubleClick={() => setRenaming(tab.id)}
                aria-selected={tab.id === activeTerm}
                onClick={(e) => ((e.ctrlKey || e.metaKey) && terms.length > 1 ? setSplitTerm(tab.id === activeTerm ? null : tab.id) : setActiveTerm(tab.id))}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return
                  const i = terms.findIndex((x) => x.id === tab.id)
                  if (e.key === 'Enter' || e.key === ' ') setActiveTerm(tab.id)
                  else if (e.key === 'F2') setRenaming(tab.id)
                  else if (e.altKey && e.key === 'ArrowLeft') {
                    e.preventDefault()
                    moveTerm(tab.id, i - 1)
                  } else if (e.altKey && e.key === 'ArrowRight') {
                    e.preventDefault()
                    moveTerm(tab.id, i + 1)
                  }
                }}
                onMouseDown={(e) => e.button === 1 && closeTerminal(tab.id)}
                title={t('term.tabHint')}
                className={cx(
                  'group flex h-9 max-w-64 shrink-0 cursor-pointer items-center gap-2 rounded-t-lg border border-b-0 px-3 text-[12.5px] transition-colors',
                  shown ? 'border-line bg-[var(--term-bg)] text-[var(--term-fg)]' : 'border-transparent text-muted hover:bg-surface-2 hover:text-fg',
                  dragging === tab.id && 'opacity-50'
                )}
              >
                <span
                  className={cx('size-1.5 shrink-0 rounded-full', tab.attention ? 'animate-pulse bg-warn' : tab.exited === undefined ? 'bg-ok' : 'bg-muted')}
                />
                {renaming === tab.id ? (
                  <input
                    autoFocus
                    defaultValue={tab.title}
                    aria-label={t('term.rename')}
                    className="w-32 rounded bg-transparent px-1 text-[12.5px] outline outline-1 outline-accent"
                    onClick={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => e.stopPropagation()}
                    onFocus={(e) => e.currentTarget.select()}
                    onBlur={(e) => {
                      renameTerm(tab.id, e.currentTarget.value)
                      setRenaming(null)
                    }}
                    onKeyDown={(e) => {
                      e.stopPropagation()
                      if (e.key === 'Enter') e.currentTarget.blur()
                      if (e.key === 'Escape') setRenaming(null)
                    }}
                  />
                ) : (
                  <span className="truncate">{tab.title}</span>
                )}
                {tab.id === split && <Columns2 className="size-3 shrink-0 opacity-70" />}
                <button
                  type="button"
                  title={t('term.closeTab')}
                  onClick={(e) => {
                    e.stopPropagation()
                    closeTerminal(tab.id)
                  }}
                  className="ml-1 rounded p-0.5 opacity-60 hover:bg-fg/10 hover:opacity-100"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )
          })}
        </div>
        <div className="mb-1 flex shrink-0 items-center gap-0.5">
          {active && (
            <IconButton
              title={t('term.copyOutput')}
              onClick={() => {
                const term = live.get(active.id)
                if (!term) return
                const { text, selection } = terminalText(term)
                if (!text) return toast({ tone: 'info', title: t('term.copyEmpty') })
                void navigator.clipboard.writeText(text).then(() => toast({ tone: 'ok', title: t(selection ? 'term.copiedSelection' : 'term.copiedOutput') }))
              }}
            >
              <ClipboardCopy className="size-4" />
            </IconButton>
          )}
          {active && (
            <IconButton title={t('term.duplicate')} onClick={() => void duplicateTerm(active.id)}>
              <Copy className="size-4" />
            </IconButton>
          )}
          <IconButton title={t('term.zoomOut')} disabled={termFont <= TERM_FONT.min} onClick={() => setTermFont(termFont - 1)}>
            <Minus className="size-4" />
          </IconButton>
          <button
            type="button"
            title={t('term.zoomReset')}
            onClick={() => setTermFont(TERM_FONT.default)}
            className="min-w-9 rounded px-1 py-1 text-center text-[11.5px] text-muted hover:bg-surface-2 hover:text-fg"
          >
            {termFont} px
          </button>
          <IconButton title={t('term.zoomIn')} disabled={termFont >= TERM_FONT.max} onClick={() => setTermFont(termFont + 1)}>
            <Plus className="size-4" />
          </IconButton>
          {terms.length > 1 && (
            <IconButton title={split ? t('term.unsplit') : t('term.split')} onClick={toggleSplit}>
              <Columns2 className={cx('size-4', split && 'text-accent')} />
            </IconButton>
          )}
        </div>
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
