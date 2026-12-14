// Command palette (Ctrl+K / Cmd+K): jump to a page or sandbox, open agents and shells, start and stop.

import { agentLabel } from '@shared/agents'
import { docsUrl } from '@shared/docs'
import {
  BookOpen,
  Bot,
  Boxes,
  Compass,
  CornerDownLeft,
  FolderOpen,
  GitCompare,
  HardDrive,
  History,
  KeyRound,
  Play,
  Plug,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Square,
  SquareTerminal
} from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useI18n } from '../i18n'
import { useStore } from '../store'
import { api } from '../util'
import { useDialogs, useStopSandbox } from './dialogs'
import { cx } from './ui'

interface Command {
  id: string
  title: string
  hint?: string
  icon: ReactNode
  run: () => void
}

/** Every word of the query must appear in the title or hint. */
function matches(c: Command, q: string): boolean {
  const hay = `${c.title} ${c.hint ?? ''}`.toLowerCase()
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w))
}

/** Words that start a word of the title count most; the sort keeps the list order among equals. */
function rank(list: Command[], q: string): Command[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const score = (c: Command) => {
    const title = c.title.toLowerCase()
    const atStart = (w: string) => title.split(/[^\p{L}\d]+/u).some((part) => part.startsWith(w))
    return words.reduce((n, w) => n + (atStart(w) ? 2 : title.includes(w) ? 1 : 0), 0)
  }
  return list
    .map((c, i) => ({ c, i, s: score(c) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.c)
}

export function Palette() {
  const { paletteOpen, setPaletteOpen, sandboxes, go, openTerminal, act, terms, setActiveTerm, openGuide } = useStore()
  const stopSandbox = useStopSandbox()
  const dialogs = useDialogs()
  const { t, lang } = useI18n()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen(!paletteOpen)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [paletteOpen, setPaletteOpen])

  useEffect(() => {
    if (paletteOpen) {
      setQ('')
      setSel(0)
    }
  }, [paletteOpen])

  const commands = useMemo<Command[]>(() => {
    const page = (id: string, title: string, icon: ReactNode, run: () => void): Command => ({ id, title, hint: t('palette.page'), icon, run })
    const list: Command[] = [
      { id: 'new', title: t('overview.new'), hint: t('palette.action'), icon: <Plus className="size-4" />, run: () => dialogs.open({ kind: 'create' }) },
      page('p:overview', t('nav.sandboxes'), <Boxes className="size-4" />, () => go({ page: 'overview' })),
      page('p:terminals', t('nav.terminals'), <SquareTerminal className="size-4" />, () => go({ page: 'terminals' })),
      page('p:network', t('nav.network'), <ShieldCheck className="size-4" />, () => go({ page: 'network' })),
      page('p:credentials', t('nav.credentials'), <KeyRound className="size-4" />, () => go({ page: 'credentials' })),
      page('p:mcp', t('nav.mcp'), <Plug className="size-4" />, () => go({ page: 'mcp' })),
      page('p:storage', t('nav.storage'), <HardDrive className="size-4" />, () => go({ page: 'storage' })),
      page('p:activity', t('nav.activity'), <History className="size-4" />, () => go({ page: 'activity' })),
      page('p:settings', t('nav.settings'), <Settings className="size-4" />, () => go({ page: 'settings' })),
      page('p:guide', t('nav.guide'), <Compass className="size-4" />, () => openGuide(0)),
      { id: 'p:help', title: t('palette.help'), hint: t('palette.action'), icon: <BookOpen className="size-4" />, run: () => api.openExternal(docsUrl(lang)) }
    ]
    for (const tab of terms) {
      list.push({
        id: `t:${tab.id}`,
        title: tab.title,
        hint: t('palette.terminal'),
        icon: <SquareTerminal className="size-4" />,
        run: () => {
          go({ page: 'terminals' })
          setActiveTerm(tab.id)
        }
      })
    }
    for (const sb of sandboxes) {
      const hint = `${sb.name} · ${agentLabel(sb.agent)}`
      const running = sb.status === 'running'
      list.push(
        {
          id: `s:${sb.name}`,
          title: sb.name,
          hint: t('palette.sandbox', { agent: agentLabel(sb.agent) }),
          icon: <Boxes className="size-4" />,
          run: () => go({ page: 'detail', name: sb.name })
        },
        // A plain shell sandbox has no agent to open.
        ...(sb.agent === 'shell'
          ? []
          : [
              {
                id: `a:${sb.name}`,
                title: t('palette.agent', { name: sb.name }),
                hint,
                icon: <Bot className="size-4" />,
                run: () => void openTerminal(sb.name, 'agent')
              }
            ]),
        {
          id: `sh:${sb.name}`,
          title: t('palette.shell', { name: sb.name }),
          hint,
          icon: <SquareTerminal className="size-4" />,
          run: () => void openTerminal(sb.name, 'shell')
        },
        {
          id: `f:${sb.name}`,
          title: t('palette.files', { name: sb.name }),
          hint,
          icon: <FolderOpen className="size-4" />,
          run: () => go({ page: 'detail', name: sb.name, tab: 'files' })
        },
        {
          id: `c:${sb.name}`,
          title: t('palette.changes', { name: sb.name }),
          hint,
          icon: <GitCompare className="size-4" />,
          run: () => go({ page: 'detail', name: sb.name, tab: 'changes' })
        },
        running
          ? {
              id: `stop:${sb.name}`,
              title: t('palette.stop', { name: sb.name }),
              hint,
              icon: <Square className="size-4" />,
              run: () => stopSandbox(sb.name)
            }
          : {
              id: `start:${sb.name}`,
              title: t('palette.start', { name: sb.name }),
              hint,
              icon: <Play className="size-4" />,
              run: () => void act(`sb:${sb.name}`, t('sb.starting', { name: sb.name }), () => api.start(sb.name), t('sb.started', { name: sb.name }))
            }
      )
    }
    return list
  }, [t, lang, dialogs, go, openGuide, terms, setActiveTerm, sandboxes, openTerminal, act, stopSandbox])

  // Without a query: pages, sandboxes and open terminals; with one: everything that matches.
  const shown = useMemo(() => {
    const qq = q.trim()
    const base = qq
      ? rank(
          commands.filter((c) => matches(c, qq)),
          qq
        )
      : commands.filter((c) => /^(new|p:|s:|t:)/.test(c.id))
    return base.slice(0, 60)
  }, [commands, q])

  useEffect(() => {
    setSel((s) => Math.min(s, Math.max(0, shown.length - 1)))
  }, [shown.length])
  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [sel])

  // The search opens on the title bar's search field: same place, a little wider, results below.
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  useEffect(() => {
    if (!paletteOpen) return
    const place = () => setAnchor(document.getElementById('sbxm-search')?.getBoundingClientRect() ?? null)
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [paletteOpen])

  if (!paletteOpen) return null
  const close = () => setPaletteOpen(false)
  const run = (c?: Command) => {
    if (!c) return
    close()
    c.run()
  }

  return (
    <div className="no-drag fixed inset-0 z-[70] bg-black/25 anim-fade" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('palette.title')}
        style={
          anchor
            ? {
                left: Math.max(8, Math.min(anchor.left - 6, window.innerWidth - Math.max(anchor.width + 12, 520) - 8)),
                top: anchor.top - 3,
                width: Math.min(Math.max(anchor.width + 12, 520), window.innerWidth - 16)
              }
            : { left: '50%', top: 4, width: 560, transform: 'translateX(-50%)' }
        }
        className="no-drag absolute overflow-hidden rounded-lg border border-line-strong bg-surface shadow-2xl anim-pop"
      >
        <div className="flex items-center gap-2 border-b border-line px-3">
          <Search className="size-3.5 text-muted" />
          <input
            autoFocus
            value={q}
            placeholder={t('palette.placeholder')}
            aria-label={t('palette.placeholder')}
            className="h-[34px] flex-1 bg-transparent text-[13px] outline-none"
            onChange={(e) => {
              setQ(e.target.value)
              setSel(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setSel((s) => Math.min(s + 1, shown.length - 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setSel((s) => Math.max(s - 1, 0))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                run(shown[sel])
              } else if (e.key === 'Escape') {
                e.preventDefault()
                close()
              }
            }}
          />
          <kbd className="rounded border border-line px-1.5 text-[11px] text-muted">Esc</kbd>
        </div>
        <div ref={listRef} className="max-h-[60vh] overflow-auto p-1.5" role="listbox">
          {shown.length === 0 && <div className="px-3 py-6 text-center text-[13px] text-muted">{t('palette.none')}</div>}
          {shown.map((c, i) => (
            <button
              key={c.id}
              type="button"
              role="option"
              aria-selected={i === sel}
              data-i={i}
              onMouseMove={() => setSel(i)}
              onClick={() => run(c)}
              className={cx('flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left', i === sel ? 'bg-accent/15' : '')}
            >
              <span className="text-muted">{c.icon}</span>
              <span className="min-w-0 flex-1 truncate text-[13.5px]">{c.title}</span>
              {c.hint && <span className="shrink-0 truncate text-[12px] text-muted">{c.hint}</span>}
              {i === sel && <CornerDownLeft className="size-3.5 shrink-0 text-muted" />}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
