// MCP servers registered with `sbx mcp`: add (in a terminal tab, because OAuth may open the
// browser), load into or unload from a running sandbox, remove.

import { Plug, PlugZap, Plus, RefreshCw, Trash2, Unplug } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Rich, useI18n } from '../i18n'
import { useStore } from '../store'
import { api } from '../util'
import { useDialogs } from './dialogs'
import { useLoader } from './Network'
import { Button, Callout, Card, cx, Empty, Field, IconButton, inputCls, SectionTitle, Spinner } from './ui'

const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,62}$/
const validUrl = (u: string) => /^dhi\.io\/\S+$/.test(u) || /^https:\/\/[^\s/@]+(\/\S*)?$/.test(u)

export function McpPage() {
  const { act, sandboxes, openGlobalTerminal, secretsTick } = useStore()
  const dialogs = useDialogs()
  const { t } = useI18n()
  const { data, loading, reload } = useLoader(() => api.mcpList(), [secretsTick])
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const running = sandboxes.filter((s) => s.status === 'running')
  const [target, setTarget] = useState('')
  useEffect(() => {
    if (!running.some((s) => s.name === target)) setTarget(running[0]?.name ?? '')
  }, [running, target])

  const nameOk = NAME_RE.test(name)
  const urlOk = validUrl(url.trim())

  return (
    <div className="h-full overflow-auto [scrollbar-gutter:stable]">
      <div className="page-x space-y-6 py-5">
        <div>
          <h1 className="text-[22px] font-semibold">{t('mcp.title')}</h1>
          <div className="text-[12.5px] text-muted">{t('mcp.subtitle')}</div>
        </div>

        <div>
          <SectionTitle
            right={
              <IconButton title={t('common.reload')} onClick={() => void reload()}>
                <RefreshCw className={cx('size-4', loading && 'animate-spin')} />
              </IconButton>
            }
          >
            {t('mcp.registered')}
          </SectionTitle>
          {running.length > 0 && (
            <div className="mb-2 flex items-center gap-2 whitespace-nowrap text-[12.5px] text-muted">
              {t('mcp.target')}
              <div className="w-60">
                <select className={inputCls} value={target} onChange={(e) => setTarget(e.target.value)} aria-label={t('mcp.target')}>
                  {running.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
          <Card className="overflow-hidden">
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
                {data.servers.map((s) => (
                  <li key={s.name} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                    <Plug className="size-4 shrink-0 text-accent" />
                    <span className="font-medium">{s.name}</span>
                    <span className="selectable min-w-0 flex-1 truncate font-mono text-[12px] text-muted">{s.detail}</span>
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
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div>
          <SectionTitle>{t('mcp.add')}</SectionTitle>
          <Card className="space-y-4 p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-[220px_1fr]">
              <Field label={t('mcp.name')} hint={name && !nameOk ? <span className="text-bad">{t('mcp.nameBad')}</span> : undefined}>
                <input className={inputCls} value={name} placeholder="notion" onChange={(e) => setName(e.target.value.trim())} />
              </Field>
              <Field label={t('mcp.url')} hint={url && !urlOk ? <span className="text-bad">{t('mcp.urlBad')}</span> : t('mcp.urlHint')}>
                <input className={cx(inputCls, 'font-mono')} value={url} placeholder="https://mcp.notion.com/mcp" onChange={(e) => setUrl(e.target.value)} />
              </Field>
            </div>
            <Callout tone="accent">
              <Rich text={t('mcp.addHint')} />
            </Callout>
            <div className="flex justify-end">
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
          </Card>
        </div>
      </div>
    </div>
  )
}
