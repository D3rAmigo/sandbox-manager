// MCP servers registered with `sbx mcp`: add (in a terminal tab, because OAuth may open the
// browser), load into or unload from a running sandbox, remove.

import { Globe, Monitor, Plug, PlugZap, Plus, RefreshCw, Trash2, Unplug } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Rich, useI18n } from '../i18n'
import { useStore } from '../store'
import { api } from '../util'
import { useDialogs } from './dialogs'
import { useLoader } from './Network'
import { Badge, Button, Card, cx, Empty, Field, IconButton, inputCls, SectionTitle, Segmented, Select, Spinner } from './ui'

const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,62}$/
const validUrl = (u: string) => /^dhi\.io\/\S+$/.test(u) || /^https:\/\/[^\s/@]+(\/\S*)?$/.test(u)

/** `sbx mcp ls` gives "type · status · url" in one text: the address stays text, the rest become badges. */
function splitDetail(detail: string): { tags: string[]; url: string } {
  const parts = detail
    .split(' · ')
    .map((p) => p.trim())
    .filter(Boolean)
  const url = parts.find((p) => /^(https?:\/\/|dhi\.io\/)/.test(p)) ?? ''
  return { tags: parts.filter((p) => p !== url), url }
}

/** One numbered step of the local-server setup. */
function Step({ n, title, hint, children }: { n: number; title: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-accent/15 text-[12px] font-semibold text-accent">{n}</div>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium">{title}</div>
        <div className="mt-0.5 text-[12px] text-muted">{hint}</div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

export function McpPage() {
  const { act, sandboxes, openGlobalTerminal, secretsTick } = useStore()
  const dialogs = useDialogs()
  const { t } = useI18n()
  const { data, loading, reload } = useLoader(() => api.mcpList(), [secretsTick])
  const [mode, setMode] = useState<'remote' | 'local'>('remote')
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [gwName, setGwName] = useState('local-mcp')
  const [gwPort, setGwPort] = useState('')
  const running = sandboxes.filter((s) => s.status === 'running')
  const [target, setTarget] = useState('')
  useEffect(() => {
    if (!running.some((s) => s.name === target)) setTarget(running[0]?.name ?? '')
  }, [running, target])

  const nameOk = NAME_RE.test(name)
  const urlOk = validUrl(url.trim())
  const gwNameOk = NAME_RE.test(gwName)
  const gwPortOk = /^\d{4,5}$/.test(gwPort) && Number(gwPort) >= 1024 && Number(gwPort) <= 65535

  return (
    <div className="h-full overflow-auto [scrollbar-gutter:stable]">
      <div className="page-x space-y-7 py-5">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-[22px] font-semibold">{t('mcp.title')}</h1>
            <div className="text-[12.5px] text-muted">{t('mcp.subtitle')}</div>
          </div>
          <IconButton title={t('common.reload')} onClick={() => void reload()}>
            <RefreshCw className={cx('size-4', loading && 'animate-spin')} />
          </IconButton>
        </div>

        <section>
          <SectionTitle>{t('mcp.registered')}</SectionTitle>
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-surface-2/60 px-4 py-2.5 text-[12.5px]">
              <span className="text-muted">{t('mcp.target')}</span>
              {running.length > 0 ? (
                <div className="w-56">
                  <Select value={target} onChange={setTarget} ariaLabel={t('mcp.target')} options={running.map((s) => ({ value: s.name, label: s.name }))} />
                </div>
              ) : (
                <Badge tone="warn">{t('mcp.noRunning')}</Badge>
              )}
            </div>
            {!data ? (
              <div className="flex items-center gap-2 p-4 text-muted">
                <Spinner /> {t('common.loading')}
              </div>
            ) : !data.ok ? (
              <div className="p-4 text-[13px] text-bad">{data.error}</div>
            ) : data.servers.length === 0 ? (
              <Empty icon={<Plug className="size-10" />} title={t('mcp.none')}>
                {t('mcp.noneHint')}
              </Empty>
            ) : (
              <ul className="divide-y divide-line">
                {data.servers.map((s) => {
                  const { tags, url: addr } = splitDetail(s.detail)
                  return (
                    <li key={s.name} className="flex items-center gap-3 px-4 py-3">
                      <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent/15 text-accent">
                        <Plug className="size-[18px]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[13.5px] font-semibold">{s.name}</span>
                          {tags.map((tag) => (
                            <Badge key={tag}>{tag}</Badge>
                          ))}
                        </div>
                        {addr && <div className="selectable mt-0.5 truncate font-mono text-[12px] text-muted">{addr}</div>}
                      </div>
                      <Button
                        size="sm"
                        icon={<PlugZap className="size-3.5" />}
                        disabled={!target}
                        title={target ? t('mcp.loadInto', { name: target }) : t('mcp.noRunning')}
                        onClick={() => void act(`mcp:${s.name}`, t('mcp.loadLabel', { server: s.name, name: target }), () => api.mcpLoad(s.name, target, true))}
                      >
                        {t('mcp.load')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Unplug className="size-3.5" />}
                        disabled={!target}
                        onClick={() =>
                          void act(`mcp:${s.name}`, t('mcp.unloadLabel', { server: s.name, name: target }), () => api.mcpLoad(s.name, target, false))
                        }
                      >
                        {t('mcp.unload')}
                      </Button>
                      <IconButton
                        title={t('mcp.remove')}
                        onClick={() =>
                          dialogs.open({
                            kind: 'confirm',
                            title: t('mcp.removeTitle', { name: s.name }),
                            danger: true,
                            confirmLabel: t('mcp.remove'),
                            body: <Rich text={t('mcp.removeBody', { name: s.name })} />,
                            onConfirm: () => void act(`mcp:${s.name}`, t('mcp.remove'), () => api.mcpRemove(s.name)).then(() => reload())
                          })
                        }
                      >
                        <Trash2 className="size-4" />
                      </IconButton>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </section>

        <section>
          <SectionTitle
            right={
              <Segmented
                value={mode}
                onChange={setMode}
                options={[
                  {
                    value: 'remote',
                    label: (
                      <>
                        <Globe className="size-3.5" /> {t('mcp.tab.remote')}
                      </>
                    )
                  },
                  {
                    value: 'local',
                    label: (
                      <>
                        <Monitor className="size-3.5" /> {t('mcp.tab.local')}
                      </>
                    )
                  }
                ]}
              />
            }
          >
            {t('mcp.add')}
          </SectionTitle>
          <Card className="space-y-4 p-4">
            {mode === 'remote' ? (
              <>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-[220px_1fr]">
                  <Field label={t('mcp.name')} hint={name && !nameOk ? <span className="text-bad">{t('mcp.nameBad')}</span> : undefined}>
                    <input className={inputCls} value={name} placeholder="notion" onChange={(e) => setName(e.target.value.trim())} />
                  </Field>
                  <Field label={t('mcp.url')} hint={url && !urlOk ? <span className="text-bad">{t('mcp.urlBad')}</span> : t('mcp.urlHint')}>
                    <input
                      className={cx(inputCls, 'font-mono')}
                      value={url}
                      placeholder="https://mcp.notion.com/mcp"
                      onChange={(e) => setUrl(e.target.value)}
                    />
                  </Field>
                </div>
                <div className="flex items-end justify-between gap-4">
                  <div className="max-w-xl text-[12px] text-muted">
                    <Rich text={t('mcp.addHint')} />
                  </div>
                  <Button
                    variant="primary"
                    icon={<Plus className="size-4" />}
                    disabled={!nameOk || !urlOk}
                    onClick={() => {
                      void openGlobalTerminal('mcp-add', { mcpName: name, mcpUrl: url.trim() })
                      setName('')
                      setUrl('')
                    }}
                  >
                    {t('mcp.addButton')}
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="text-[12.5px] text-muted">
                  <Rich text={t('mcp.gw.hint')} />
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-[220px_140px]">
                  <Field label={t('mcp.gw.name')} hint={gwName && !gwNameOk ? <span className="text-bad">{t('mcp.nameBad')}</span> : undefined}>
                    <input className={inputCls} value={gwName} onChange={(e) => setGwName(e.target.value.trim())} />
                  </Field>
                  <Field label={t('mcp.gw.port')} hint={gwPort && !gwPortOk ? <span className="text-bad">{t('mcp.gw.portBad')}</span> : undefined}>
                    <input className={cx(inputCls, 'font-mono')} value={gwPort} placeholder="8080" onChange={(e) => setGwPort(e.target.value.trim())} />
                  </Field>
                </div>
                <div className="space-y-3 border-t border-line pt-4">
                  <Step n={1} title={t('mcp.gw.step1')} hint={t('mcp.gw.step1Hint')}>
                    <Button
                      icon={<Plus className="size-4" />}
                      disabled={!gwNameOk}
                      onClick={() => void openGlobalTerminal('mcp-gateway-secret', { mcpName: gwName })}
                    >
                      {t('mcp.gw.step1Button')}
                    </Button>
                  </Step>
                  <Step n={2} title={t('mcp.gw.step2')} hint={t('mcp.gw.step2Hint')}>
                    <Button
                      variant="primary"
                      icon={<Plus className="size-4" />}
                      disabled={!gwNameOk || !gwPortOk}
                      onClick={() => void openGlobalTerminal('mcp-gateway-add', { mcpName: gwName, mcpPort: Number(gwPort) })}
                    >
                      {t('mcp.gw.step2Button')}
                    </Button>
                  </Step>
                </div>
              </>
            )}
          </Card>
        </section>
      </div>
    </div>
  )
}
