// "Access": API keys and sign-ins for the agents, stored with `sbx secret`.
// Values go from the password field straight to sbx on stdin; the app keeps no copy.

import { agentsForService } from '@shared/agents'
import type { SecretList } from '@shared/types'
import { KeyRound, LogIn, RefreshCw, Save, ShieldCheck, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Rich, useI18n } from '../i18n'
import { useStore } from '../store'
import { api } from '../util'
import { useDialogs } from './dialogs'
import { Button, Callout, Card, Field, IconButton, inputCls, SectionTitle, Spinner } from './ui'

export function CredentialsPage() {
  const { act, sandboxes, openTerminal, secretsTick } = useStore()
  const { t } = useI18n()
  const dialogs = useDialogs()
  const [list, setList] = useState<SecretList | null>(null)
  const [services, setServices] = useState<string[]>([])
  const [service, setService] = useState('')
  const [scope, setScope] = useState('')
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)

  const reload = useCallback(async () => {
    setList(await api.secretList())
  }, [])
  // biome-ignore lint/correctness/useExhaustiveDependencies: secretsTick only triggers a reload after an OpenAI sign-in.
  useEffect(() => {
    void reload()
  }, [reload, secretsTick])
  useEffect(() => {
    void api.secretServices().then((s) => {
      setServices(s)
      // Start with openai, not anthropic: that is where a Claude sign-in usually sits, and saving would replace it.
      setService((cur) => cur || (s.includes('openai') ? 'openai' : (s[0] ?? '')))
    })
  }, [])

  const exists = !!list?.secrets.some((s) => s.service === service && (s.sandbox ?? '') === scope)
  const usedBy = (svc: string, oauth = false) =>
    agentsForService(svc, oauth)
      .map((a) => a.name)
      .join(', ') || '–'

  const save = async () => {
    setBusy(true)
    const r = await act(
      'secret',
      t('cred.saveLabel', { service }),
      () => api.secretSet(service, value, scope || undefined, exists),
      t('cred.saved', { service })
    )
    setBusy(false)
    if (r.ok) setValue('')
    void reload()
  }

  const remove = (svc: string, sandbox?: string) =>
    dialogs.open({
      kind: 'confirm',
      title: t('cred.removeTitle', { service: svc }),
      danger: true,
      confirmLabel: t('common.remove'),
      body: <p>{t('cred.removeWarn')}</p>,
      onConfirm: async () => {
        await act('secret', t('cred.removeLabel', { service: svc }), () => api.secretRemove(svc, sandbox), t('cred.removed', { service: svc }))
        void reload()
      }
    })

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-end gap-3 px-6 pb-4 pt-5">
        <div className="flex-1">
          <h1 className="text-[22px] font-semibold">{t('cred.title')}</h1>
          <div className="text-[12.5px] text-muted">{t('cred.subtitle')}</div>
        </div>
        <Button icon={<RefreshCw className="size-4" />} onClick={() => void reload()}>
          {t('common.reload')}
        </Button>
      </div>
      <div className="min-h-0 max-w-5xl flex-1 space-y-6 overflow-auto px-6 pb-6">
        <Callout tone="accent" icon={<ShieldCheck className="size-4" />}>
          {t('cred.info')}
        </Callout>

        <div>
          <SectionTitle>{t('cred.stored')}</SectionTitle>
          <Card className="overflow-hidden">
            {!list ? (
              <div className="flex items-center gap-2 px-4 py-4 text-[13px] text-muted">
                <Spinner /> {t('common.loading')}
              </div>
            ) : !list.ok ? (
              <div className="px-4 py-4 text-[13px] text-bad">{list.error}</div>
            ) : !list.secrets.length ? (
              <div className="px-4 py-4 text-[13px] text-muted">{t('cred.none')}</div>
            ) : (
              <table className="w-full text-[13px]">
                <thead className="text-left text-[11.5px] uppercase tracking-wide text-muted">
                  <tr className="border-b border-line">
                    <th className="px-4 py-2 font-medium">{t('cred.service')}</th>
                    <th className="px-2 font-medium">{t('cred.type')}</th>
                    <th className="px-2 font-medium">{t('cred.scope')}</th>
                    <th className="px-2 font-medium">{t('cred.usedBy')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.secrets.map((s) => (
                    <tr key={`${s.service}:${s.sandbox ?? ''}`} className="border-b border-line last:border-0">
                      <td className="px-4 py-2 font-mono">{s.service}</td>
                      <td className="px-2">{s.oauth ? t('cred.oauth') : t('cred.key')}</td>
                      <td className="px-2">{s.sandbox ? t('cred.oneSandbox', { name: s.sandbox }) : t('cred.allSandboxes')}</td>
                      <td className="px-2 text-muted">{usedBy(s.service, s.oauth)}</td>
                      <td className="w-10 pr-2 text-right">
                        <IconButton title={t('cred.remove')} onClick={() => remove(s.service, s.sandbox)}>
                          <Trash2 className="size-4" />
                        </IconButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div>
            <SectionTitle>{t('cred.add')}</SectionTitle>
            <Card className="space-y-3 p-4">
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('cred.service')}>
                  <select className={inputCls} value={service} onChange={(e) => setService(e.target.value)}>
                    {services.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t('cred.scope')}>
                  <select className={inputCls} value={scope} onChange={(e) => setScope(e.target.value)}>
                    <option value="">{t('cred.allSandboxes')}</option>
                    {sandboxes.map((s) => (
                      <option key={s.name} value={s.name}>
                        {t('cred.oneSandbox', { name: s.name })}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              {service && (
                <div className="text-[12px] text-muted">
                  {t('cred.usedBy')}: {usedBy(service)}
                </div>
              )}
              <Field label={t('cred.value')} hint={service === 'github' ? <Rich text={t('cred.github')} /> : t('cred.valueHint')}>
                <input
                  type="password"
                  className={`${inputCls} font-mono`}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                />
              </Field>
              {exists && <div className="text-[12px] text-warn">{t('cred.replace')}</div>}
              <Button variant="primary" busy={busy} disabled={!service || !value.trim()} icon={<Save className="size-4" />} onClick={() => void save()}>
                {t('cred.save')}
              </Button>
            </Card>
          </div>

          <div>
            <SectionTitle>{t('cred.oauthTitle')}</SectionTitle>
            <Card className="space-y-3 p-4">
              <div className="flex gap-3 text-[13px]">
                <KeyRound className="mt-0.5 size-4 shrink-0 text-accent" />
                <div>
                  <Rich text={t('cred.oauthText')} />
                </div>
              </div>
              <Button icon={<LogIn className="size-4" />} onClick={() => void openTerminal('', 'openai-oauth')}>
                {t('cred.oauthButton')}
              </Button>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}
