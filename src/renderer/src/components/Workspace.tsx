import type { ChangedFile, CmdResult, Sandbox } from '@shared/types'
import { ArrowUp, Download, File, FilePlus2, Folder, FolderOpen, FolderUp, GitBranch, GitCompare, Home, Play, RefreshCw, Upload } from 'lucide-react'
import { type DragEvent, useEffect, useMemo, useState } from 'react'
import { useI18n } from '../i18n'
import { useStore } from '../store'
import { api, resultText } from '../util'
import { useLoader } from './Network'
import { Badge, Button, Card, cx, Empty, IconButton, Spinner } from './ui'

/** Files and changes need a running sandbox; this offers to start it. */
function NotRunning({ sb }: { sb: Sandbox }) {
  const { act, busy } = useStore()
  const { t } = useI18n()
  return (
    <Empty icon={<Play className="size-10" />} title={t('extras.notRunning')}>
      <div className="mt-3">
        <Button
          variant="primary"
          icon={<Play className="size-4" />}
          busy={!!busy[`sb:${sb.name}`]}
          onClick={() => void act(`sb:${sb.name}`, t('sb.starting', { name: sb.name }), () => api.start(sb.name), t('sb.started', { name: sb.name }))}
        >
          {t('extras.start')}
        </Button>
      </div>
    </Empty>
  )
}

const parentOf = (p: string) => (p === '/' ? '/' : p.replace(/\/[^/]+$/, '') || '/')
const join = (dir: string, name: string) => (dir === '/' ? `/${name}` : `${dir}/${name}`)

export function FilesTab({ sb }: { sb: Sandbox }) {
  const { toast } = useStore()
  const { t } = useI18n()
  const [dir, setDir] = useState('')
  const [pathInput, setPathInput] = useState('')
  const [dragging, setDragging] = useState(false)
  const [working, setWorking] = useState('')
  const running = sb.status === 'running'
  const { data, loading, reload } = useLoader(() => (running ? api.filesList(sb.name, dir) : Promise.resolve(null)), [sb.name, dir, running])
  const home = data?.ok && dir === '' ? data.path : null
  const [workdir, setWorkdir] = useState<string | null>(null)
  useEffect(() => {
    if (home) setWorkdir(home)
  }, [home])
  useEffect(() => {
    if (data?.path) setPathInput(data.path)
  }, [data?.path])

  if (!running) return <NotRunning sb={sb} />
  const cur = data?.path ?? dir

  const report = (results: CmdResult[], what: string) => {
    if (results.length === 0) return
    const bad = results.filter((r) => !r.ok)
    if (bad.length) toast({ tone: 'bad', title: t('files.failed', { what }), body: bad.map(resultText).join('\n') })
    else toast({ tone: 'ok', title: t('files.uploaded', { count: results.length, dir: cur }) })
    void reload()
  }
  const upload = async (fn: () => Promise<CmdResult[]>) => {
    setWorking(t('files.uploading'))
    try {
      // A rejected argument comes back as one CmdResult instead of a list.
      const r: CmdResult[] | CmdResult = await fn()
      report(Array.isArray(r) ? r : [r], t('files.upload'))
    } finally {
      setWorking('')
    }
  }
  const download = async (name: string) => {
    setWorking(t('files.downloading', { name }))
    try {
      const r = await api.filesDownload(sb.name, join(cur, name))
      if (r.cancelled) return
      if (!r.ok) toast({ tone: 'bad', title: t('files.failed', { what: name }), body: resultText(r) })
      else {
        toast({ tone: 'ok', title: t('files.downloaded', { name }) })
        if (r.dest) api.revealDownload(r.dest)
      }
    } finally {
      setWorking('')
    }
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const paths = [...e.dataTransfer.files].map((f) => api.pathForFile(f)).filter(Boolean)
    if (paths.length) void upload(() => api.filesUpload(sb.name, paths, cur))
  }

  return (
    <div
      className="relative space-y-3"
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
      onDrop={onDrop}
    >
      <div className="flex flex-wrap items-center gap-2">
        <IconButton title={t('files.up')} disabled={cur === '/'} onClick={() => setDir(parentOf(cur))}>
          <ArrowUp className="size-4" />
        </IconButton>
        <IconButton title={t('files.home')} disabled={!workdir} onClick={() => workdir && setDir(workdir)}>
          <Home className="size-4" />
        </IconButton>
        <input
          className="min-w-64 flex-1 rounded-md border border-line bg-surface-2 px-2.5 py-1.5 font-mono text-[12.5px] outline-none focus:border-accent"
          value={pathInput}
          aria-label={t('files.path')}
          onChange={(e) => setPathInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && pathInput.startsWith('/') && setDir(pathInput)}
        />
        <IconButton title={t('common.reload')} onClick={() => void reload()}>
          <RefreshCw className={cx('size-4', loading && 'animate-spin')} />
        </IconButton>
        <Button icon={<Upload className="size-4" />} onClick={() => void upload(() => api.filesPickUpload(sb.name, cur))}>
          {t('files.uploadFiles')}
        </Button>
        <Button icon={<FolderUp className="size-4" />} onClick={() => void upload(() => api.filesPickUpload(sb.name, cur, true))}>
          {t('files.uploadFolder')}
        </Button>
      </div>
      <div className="text-[12px] text-muted">
        {working ? (
          <span className="inline-flex items-center gap-2">
            <Spinner /> {working}
          </span>
        ) : (
          t('files.dropHint')
        )}
      </div>
      <Card className={cx('overflow-hidden', dragging && 'ring-2 ring-accent')}>
        {!data ? (
          <div className="flex items-center gap-2 p-4 text-muted">
            <Spinner /> {t('common.loading')}
          </div>
        ) : !data.ok ? (
          <div className="p-4 text-[13px] text-bad">{data.error}</div>
        ) : data.entries.length === 0 ? (
          <div className="p-4 text-[13px] text-muted">{t('files.empty')}</div>
        ) : (
          <ul className="max-h-[60vh] divide-y divide-line overflow-auto">
            {data.entries.map((e) => (
              <li key={e.name} className="group flex items-center gap-3 px-4 py-1.5 text-[13px] hover:bg-surface-2/60">
                {e.dir ? <Folder className="size-4 shrink-0 text-accent" /> : <File className="size-4 shrink-0 text-muted" />}
                {e.dir ? (
                  <button type="button" className="min-w-0 flex-1 truncate text-left hover:underline" onClick={() => setDir(join(cur, e.name))}>
                    {e.name}
                  </button>
                ) : (
                  <span className="selectable min-w-0 flex-1 truncate">{e.name}</span>
                )}
                <IconButton title={t('files.download')} className="opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={() => void download(e.name)}>
                  <Download className="size-4" />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {dragging && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl border-2 border-dashed border-accent bg-accent/10 text-[14px] font-medium text-accent">
          <FilePlus2 className="mr-2 size-5" /> {t('files.dropHere', { dir: cur })}
        </div>
      )}
    </div>
  )
}

const STATUS_TONE: Record<string, 'ok' | 'bad' | 'warn' | 'accent' | 'neutral'> = {
  A: 'ok',
  '?': 'ok',
  D: 'bad',
  M: 'warn',
  R: 'accent',
  C: 'accent',
  U: 'bad'
}

function statusLetter(f: ChangedFile): string {
  if (f.untracked) return '?'
  const x = f.status[0] !== ' ' ? f.status[0] : f.status[1]
  return x || 'M'
}

const DIFF_INITIAL_LINES = 3000

function DiffView({ text }: { text: string }) {
  const { t } = useI18n()
  const lines = useMemo(() => text.split('\n'), [text])
  const [expandedFor, setExpandedFor] = useState<string | null>(null)
  const clipped = expandedFor !== text && lines.length > DIFF_INITIAL_LINES
  const shown = clipped ? lines.slice(0, DIFF_INITIAL_LINES) : lines
  return (
    <>
      <pre className="selectable overflow-auto p-3 font-mono text-[12px] leading-[1.45]">
        {shown.map((l, i) => (
          <div
            key={i}
            className={cx(
              'px-1 whitespace-pre',
              l.startsWith('+') && !l.startsWith('+++') && 'bg-ok/10 text-ok',
              l.startsWith('-') && !l.startsWith('---') && 'bg-bad/10 text-bad',
              l.startsWith('@@') && 'text-accent',
              (l.startsWith('diff ') || l.startsWith('index ') || l.startsWith('+++') || l.startsWith('---')) && 'text-muted'
            )}
          >
            {l || ' '}
          </div>
        ))}
      </pre>
      {clipped && (
        <div className="border-t border-line px-4 py-2">
          <Button size="sm" variant="subtle" onClick={() => setExpandedFor(text)}>
            {t('changes.showAll', { count: lines.length })}
          </Button>
        </div>
      )}
    </>
  )
}

export function ChangesTab({ sb }: { sb: Sandbox }) {
  const { t } = useI18n()
  const running = sb.status === 'running'
  const { data, loading, reload } = useLoader(() => (running ? api.changes(sb.name) : Promise.resolve(null)), [sb.name, running])
  const [selected, setSelected] = useState<ChangedFile | null>(null)
  const diff = useLoader(
    () => (selected ? api.diff(sb.name, selected.path, selected.untracked) : Promise.resolve(null)),
    [sb.name, selected?.path, selected?.untracked, data]
  )
  useEffect(() => {
    if (!data?.ok) return setSelected(null)
    setSelected((s) => (s && data.files.some((f) => f.path === s.path) ? s : (data.files[0] ?? null)))
  }, [data])

  if (!running) return <NotRunning sb={sb} />
  if (!data)
    return (
      <div className="flex items-center gap-2 text-muted">
        <Spinner /> {t('common.loading')}
      </div>
    )
  if (!data.ok)
    return (
      <Empty icon={<GitCompare className="size-10" />} title={data.notRepo ? t('changes.notRepo') : t('changes.failed')}>
        <div className="selectable font-mono text-[12px]">{data.notRepo ? data.dir : data.error}</div>
      </Empty>
    )

  return (
    <div className="flex h-full min-h-[420px] flex-col gap-3">
      <div className="flex items-center gap-3 text-[13px]">
        <Badge tone="accent">
          <GitBranch className="size-3" /> {data.branch ?? '–'}
        </Badge>
        <span className="font-mono text-[12px] text-muted">{data.dir}</span>
        <span className="text-muted">· {t('changes.count', { count: data.files.length })}</span>
        <div className="flex-1" />
        <IconButton title={t('common.reload')} onClick={() => void reload()}>
          <RefreshCw className={cx('size-4', loading && 'animate-spin')} />
        </IconButton>
      </div>
      {data.files.length === 0 ? (
        <Empty icon={<GitCompare className="size-10" />} title={t('changes.none')}>
          {t('changes.noneHint')}
        </Empty>
      ) : (
        <div className="flex min-h-0 flex-1 gap-3">
          <Card className="w-80 shrink-0 overflow-auto p-1.5">
            {data.files.map((f) => {
              const s = statusLetter(f)
              return (
                <button
                  key={f.path}
                  type="button"
                  aria-current={selected?.path === f.path}
                  onClick={() => setSelected(f)}
                  className={cx(
                    'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px]',
                    selected?.path === f.path ? 'bg-accent/15' : 'hover:bg-surface-2'
                  )}
                >
                  <Badge tone={STATUS_TONE[s] ?? 'neutral'}>{s === '?' ? 'N' : s}</Badge>
                  <span className="min-w-0 flex-1 truncate font-mono text-[12px]" title={f.path}>
                    {f.path}
                  </span>
                </button>
              )
            })}
          </Card>
          <Card className="min-w-0 flex-1 overflow-auto">
            {!selected ? null : diff.loading && !diff.data ? (
              <div className="flex items-center gap-2 p-4 text-muted">
                <Spinner /> {t('common.loading')}
              </div>
            ) : diff.data && !diff.data.ok ? (
              <div className="p-4 text-[13px] text-bad">{diff.data.error}</div>
            ) : diff.data?.diff ? (
              <>
                <DiffView text={diff.data.diff} />
                {diff.data.truncated && <div className="px-4 pb-3 text-[12px] text-warn">{t('changes.truncated')}</div>}
              </>
            ) : (
              <div className="p-4 text-[13px] text-muted">{t('changes.binary')}</div>
            )}
          </Card>
        </div>
      )}
      <div className="flex items-center gap-1.5 text-[12px] text-muted">
        <FolderOpen className="size-3.5" /> {t('changes.hint')}
      </div>
    </div>
  )
}
