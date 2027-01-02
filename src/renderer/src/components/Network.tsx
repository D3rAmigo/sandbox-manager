import { groupHosts, groupRule } from '@shared/hostgroup'
import { APT_HOST, aptAccess, detectGlobalMode, detectNetMode, type NetMode } from '@shared/netmode'
import { portExposed } from '@shared/security'
import type { Approval, PolicyLog, PolicyRule, Sandbox } from '@shared/types'
import { Ban, Cable, ChevronRight, CircleCheck, Copy, Globe, Lock, Plus, RefreshCw, ShieldAlert, ShieldCheck, Trash2, TriangleAlert } from 'lucide-react'
import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { Rich, useI18n } from '../i18n'
import { useStore } from '../store'
import { api, fmtDate, fmtRelative, portLabel, portSpecOf } from '../util'
import { RiskNote, useDialogs } from './dialogs'
import { Badge, Button, Callout, Card, cx, IconButton, inputCls, SectionTitle, Segmented, Select } from './ui'

export function useLoader<T>(fn: () => Promise<T>, deps: unknown[]): { data: T | null; loading: boolean; reload: () => Promise<void> } {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  // fn changes on every render; the caller says through deps when it has to run again.
  const fnRef = useRef(fn)
  fnRef.current = fn
  // Only the newest request may set the data: a slow answer to an older one is dropped.
  const latest = useRef(0)
  const reload = useCallback(async () => {
    const mine = ++latest.current
    setLoading(true)
    try {
      const result = await fnRef.current()
      if (mine === latest.current) setData(result)
    } finally {
      if (mine === latest.current) setLoading(false)
    }
  }, [])
  const key = JSON.stringify(deps)
  // biome-ignore lint/correctness/useExhaustiveDependencies: key stands for the caller deps.
  useEffect(() => {
    void reload()
  }, [reload, key])
  return { data, loading, reload }
}

const isGlobal = (r: PolicyRule) => r.scope === 'global'

function RuleRow({ rule, onRemove }: { rule: PolicyRule; onRemove?: () => void }) {
  const { t } = useI18n()
  const [expanded, setExpanded] = useState(false)
  const many = rule.resources.length > 4
  const shown = expanded || !many ? rule.resources : rule.resources.slice(0, 4)
  return (
    <tr className="border-b border-line align-top last:border-0">
      <td className="py-2 pl-3 pr-2">
        <Badge tone={rule.decision === 'allow' ? 'ok' : 'bad'}>
          {rule.decision === 'allow' ? <CircleCheck className="size-3" /> : <Ban className="size-3" />}
          {rule.decision}
        </Badge>
      </td>
      <td className="px-2 py-2">
        <div className="flex flex-wrap gap-1">
          {shown.map((r) => (
            <code key={r} className="selectable rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[11.5px]">
              {r}
            </code>
          ))}
          {many && (
            <button type="button" className="text-[12px] text-accent hover:underline" onClick={() => setExpanded((e) => !e)}>
              {expanded ? t('rules.less') : t('rules.more', { n: rule.resources.length - 4 })}
            </button>
          )}
        </div>
      </td>
      <td className="px-2 py-2 text-[12px] text-muted">
        <div>{rule.name !== rule.id ? rule.name : rule.resource_type}</div>
        <div className="opacity-75">
          {rule.provenance?.created_via ?? '–'} · {rule.origin ?? ''}
          {rule.status && rule.status !== 'active' ? ` · ${rule.status}` : ''}
        </div>
      </td>
      <td className="w-10 py-1.5 pr-2 text-right">
        {onRemove && rule.editable ? (
          <IconButton title={t('rules.remove')} onClick={onRemove}>
            <Trash2 className="size-4" />
          </IconButton>
        ) : (
          <span title={t('rules.locked')} className="inline-flex size-8 items-center justify-center text-muted/60">
            <Lock className="size-3.5" />
          </span>
        )}
      </td>
    </tr>
  )
}

/** More rules than this get a search box. */
const SEARCH_FROM = 5

function RulesTable({ rules, onRemove }: { rules: PolicyRule[]; onRemove?: (r: PolicyRule) => void }) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  if (!rules.length) return <div className="px-3 py-4 text-[13px] text-muted">{t('rules.none')}</div>
  const q = query.trim().toLowerCase()
  const shown = q ? rules.filter((r) => `${r.decision} ${r.name} ${r.resources.join(' ')}`.toLowerCase().includes(q)) : rules
  return (
    <>
      {rules.length > SEARCH_FROM && (
        <div className="flex items-center gap-2 border-b border-line px-3 py-2">
          <input className={inputCls} placeholder={t('rules.search')} aria-label={t('rules.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
          <span className="shrink-0 text-[12px] text-muted">{t('rules.shown', { shown: shown.length, total: rules.length })}</span>
        </div>
      )}
      {shown.length === 0 ? (
        <div className="px-3 py-4 text-[13px] text-muted">{t('rules.noMatches')}</div>
      ) : (
        <table className="w-full text-[13px]">
          <tbody>
            {shown.map((r) => (
              <RuleRow key={r.id} rule={r} onRemove={onRemove ? () => onRemove(r) : undefined} />
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}

function AddRule({ sandbox, onAdded }: { sandbox?: string; onAdded: () => void }) {
  const { act } = useStore()
  const dialogs = useDialogs()
  const { t } = useI18n()
  const [decision, setDecision] = useState<'allow' | 'deny'>('allow')
  const [res, setRes] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    if (!res.trim()) return
    const run = async () => {
      setBusy(true)
      const rule = `${decision} ${res.trim()}`
      const r = await act('policy', t('rule.addLabel', { rule }), () => api.policyAdd(decision, res.trim(), sandbox), t('rule.added', { rule }))
      setBusy(false)
      if (r.ok) {
        setRes('')
        onAdded()
      }
    }
    if (!sandbox) {
      dialogs.open({
        kind: 'confirm',
        title: t('rule.addGlobalTitle'),
        danger: true,
        confirmLabel: t('rule.addGlobal'),
        typed: 'global',
        body: (
          <Callout tone="warn" icon={<TriangleAlert className="size-4 text-warn" />}>
            <Rich text={t('rule.addGlobalWarn', { rule: `${decision} ${res.trim()}` })} />
          </Callout>
        ),
        onConfirm: () => void run()
      })
    } else void run()
  }
  return (
    <div className="flex items-center gap-2">
      <Segmented
        value={decision}
        onChange={setDecision}
        options={[
          { value: 'allow', label: 'allow' },
          { value: 'deny', label: 'deny' }
        ]}
      />
      <input
        className={`${inputCls} flex-1 font-mono text-[12.5px]`}
        placeholder="api.example.com, *.example.org, 10.0.0.0/8, host:443"
        value={res}
        onChange={(e) => setRes(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && void submit()}
      />
      <Button variant={sandbox ? 'primary' : 'danger'} busy={busy} disabled={!res.trim()} icon={<Plus className="size-4" />} onClick={() => void submit()}>
        {sandbox ? t('rule.add') : t('rule.addGlobal')}
      </Button>
    </div>
  )
}

function useRemoveRule(sandbox: string | undefined, reload: () => void) {
  const { act } = useStore()
  const { t } = useI18n()
  const dialogs = useDialogs()
  return (r: PolicyRule) => {
    const global = isGlobal(r)
    dialogs.open({
      kind: 'confirm',
      title: global ? t('rule.removeGlobalTitle') : t('rule.removeTitle'),
      danger: true,
      confirmLabel: t('common.remove'),
      typed: global ? 'global' : undefined,
      body: (
        <div className="space-y-3">
          {global && (
            <Callout tone="warn" icon={<TriangleAlert className="size-4 text-warn" />}>
              <Rich text={t('rule.removeGlobalWarn')} />
            </Callout>
          )}
          <div className="text-[13px]">
            <code>{r.decision}</code> {r.resources.slice(0, 6).join(', ')}
            {r.resources.length > 6 ? ` … (+${r.resources.length - 6})` : ''}
            <div className="mt-1 font-mono text-[11.5px] text-muted">{t('rule.id', { id: r.id })}</div>
          </div>
        </div>
      ),
      onConfirm: async () => {
        const res = await act('policy', t('rule.removeTitle'), () => api.policyRemove(r.id, global ? undefined : (sandbox ?? r.sandbox_id)), t('rule.removed'))
        if (res.ok) reload()
      }
    })
  }
}

function PolicyLogView({ sandbox, onChanged }: { sandbox?: string; onChanged?: () => void }) {
  const { data, loading, reload } = useLoader<{ ok: boolean; log: PolicyLog; error?: string }>(() => api.policyLog(sandbox), [sandbox])
  const { act, sandboxes } = useStore()
  const { t } = useI18n()
  const [which, setWhich] = useState<'blocked' | 'allowed'>('blocked')
  const [grouped, setGrouped] = useState(() => localStorage.getItem('logGrouped') !== 'off')
  const [open, setOpen] = useState<Set<string>>(new Set())
  const rows = data?.log[which] ?? []
  const groups = grouped ? groupHosts(rows) : []
  const toggleGroup = (key: string) =>
    setOpen((o) => {
      const n = new Set(o)
      if (!n.delete(key)) n.add(key)
      return n
    })
  const setGroupedSaved = (on: boolean) => {
    setGrouped(on)
    localStorage.setItem('logGrouped', on ? 'on' : 'off')
  }
  // The log names a sandbox by id or by name; a rule is only ever added for one sandbox, never globally.
  const nameOf = (idOrName: string) => sandboxes.find((s) => s.id === idOrName || s.name === idOrName)?.name
  const allow = async (host: string, target: string) => {
    const rule = `allow ${host.replaceAll(',', ', ')}`
    const r = await act('policy', t('rule.addLabel', { rule }), () => api.policyAdd('allow', host, target), t('rule.added', { rule }))
    if (r.ok) {
      void reload()
      onChanged?.()
    }
  }
  return (
    <div>
      <SectionTitle
        right={
          <>
            <label className="flex cursor-pointer items-center gap-1.5 text-[12.5px] text-muted">
              <input type="checkbox" checked={grouped} onChange={(e) => setGroupedSaved(e.target.checked)} />
              {t('log.grouped')}
            </label>
            <Segmented
              value={which}
              onChange={setWhich}
              options={[
                { value: 'blocked', label: t('log.blocked', { n: data?.log.blocked.length ?? 0 }) },
                { value: 'allowed', label: t('log.allowed', { n: data?.log.allowed.length ?? 0 }) }
              ]}
            />
            <IconButton title={t('common.reload')} onClick={() => void reload()}>
              <RefreshCw className={cx('size-4', loading && 'animate-spin')} />
            </IconButton>
          </>
        }
      >
        {t('log.title')}
      </SectionTitle>
      <Card className="overflow-hidden">
        {data && !data.ok ? (
          <div className="p-3 text-[13px] text-bad">{data.error}</div>
        ) : rows.length === 0 ? (
          <div className="p-4 text-[13px] text-muted">{loading ? t('common.loading') : t('log.empty')}</div>
        ) : (
          <div className="max-h-80 overflow-auto">
            <table className="w-full text-[12.5px]">
              <thead className="sticky top-0 bg-surface">
                <tr className="border-b border-line text-left text-muted">
                  {!sandbox && <th className="px-3 py-2 font-medium">{t('log.sandbox')}</th>}
                  <th className="px-3 py-2 font-medium">{t('log.host')}</th>
                  <th className="px-2 font-medium">{t('log.count')}</th>
                  <th className="px-2 font-medium">{t('log.last')}</th>
                  {which === 'blocked' && <th className="px-2 font-medium">{t('log.reason')}</th>}
                  {which === 'blocked' && <th className="px-2" />}
                </tr>
              </thead>
              <tbody>
                {grouped
                  ? groups.map((g) => {
                      const target = sandbox ?? nameOf(g.sandbox_id)
                      const many = g.entries.length > 1
                      const isOpen = open.has(g.key)
                      const rule = groupRule(g)
                      return (
                        <Fragment key={g.key}>
                          <tr className="border-b border-line last:border-0">
                            {!sandbox && <td className="px-3 py-1.5">{nameOf(g.sandbox_id) ?? g.sandbox_id}</td>}
                            <td className="selectable px-3 py-1.5 font-mono">
                              {many ? (
                                <button
                                  type="button"
                                  aria-expanded={isOpen}
                                  className="flex items-center gap-1 text-left hover:text-accent"
                                  onClick={() => toggleGroup(g.key)}
                                >
                                  <ChevronRight className={cx('size-3.5 shrink-0 transition-transform', isOpen && 'rotate-90')} />
                                  {g.domain}
                                  <span className="ml-1 font-sans text-[11.5px] text-muted">{t('log.hosts', { n: g.entries.length })}</span>
                                </button>
                              ) : (
                                <span className="pl-[18px]">{g.entries[0].host}</span>
                              )}
                            </td>
                            <td className="px-2">{g.count || ''}</td>
                            <td className="px-2 whitespace-nowrap text-muted" title={fmtDate(g.last_seen)}>
                              {fmtRelative(g.last_seen)}
                            </td>
                            {which === 'blocked' && <td className="px-2 text-muted">{g.reason}</td>}
                            {which === 'blocked' && (
                              <td className="px-2 py-1 text-right">
                                {target ? (
                                  <Button
                                    size="sm"
                                    variant="subtle"
                                    title={t('log.allowGroupTip', { rule: rule.replaceAll(',', ', ') })}
                                    icon={<CircleCheck className="size-3.5" />}
                                    onClick={() => void allow(rule, target)}
                                  >
                                    {many ? t('log.allowGroup') : t('log.allowHost')}
                                  </Button>
                                ) : null}
                              </td>
                            )}
                          </tr>
                          {many &&
                            isOpen &&
                            g.entries.map((e, i) => (
                              <tr key={`${g.key}-${i}`} className="border-b border-line bg-surface-2/40 last:border-0">
                                {!sandbox && <td />}
                                <td className="selectable py-1 pl-9 pr-3 font-mono text-[12px]">{e.host}</td>
                                <td className="px-2">{e.count ?? ''}</td>
                                <td className="px-2 whitespace-nowrap text-muted" title={fmtDate(e.last_seen)}>
                                  {fmtRelative(e.last_seen)}
                                </td>
                                {which === 'blocked' && <td className="px-2 text-muted">{e.reason}</td>}
                                {which === 'blocked' && (
                                  <td className="px-2 py-1 text-right">
                                    {target ? (
                                      <Button size="sm" variant="subtle" icon={<CircleCheck className="size-3.5" />} onClick={() => void allow(e.host, target)}>
                                        {t('log.allowHost')}
                                      </Button>
                                    ) : null}
                                  </td>
                                )}
                              </tr>
                            ))}
                        </Fragment>
                      )
                    })
                  : rows.map((e, i) => (
                      <tr key={i} className="border-b border-line last:border-0">
                        {!sandbox && <td className="px-3 py-1.5">{nameOf(e.sandbox_id) ?? e.sandbox_id}</td>}
                        <td className="selectable px-3 py-1.5 font-mono">{e.host}</td>
                        <td className="px-2">{e.count ?? ''}</td>
                        <td className="px-2 whitespace-nowrap text-muted" title={fmtDate(e.last_seen)}>
                          {fmtRelative(e.last_seen)}
                        </td>
                        {which === 'blocked' && <td className="px-2 text-muted">{e.reason}</td>}
                        {which === 'blocked' && (
                          <td className="px-2 py-1 text-right">
                            {(sandbox ?? nameOf(e.sandbox_id)) ? (
                              <Button
                                size="sm"
                                variant="subtle"
                                icon={<CircleCheck className="size-3.5" />}
                                onClick={() => void allow(e.host, (sandbox ?? nameOf(e.sandbox_id)) as string)}
                              >
                                {t('log.allowHost')}
                              </Button>
                            ) : null}
                          </td>
                        )}
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}

function ApprovalsView({ sandbox }: { sandbox?: string }) {
  const { act } = useStore()
  const { t } = useI18n()
  const { data, loading, reload } = useLoader<{ ok: boolean; approvals: Approval[]; error?: string }>(() => api.approvals(), [])
  const list = (data?.approvals ?? []).filter((a) => !sandbox || a.sandbox_name === sandbox)
  return (
    <div>
      <SectionTitle
        right={
          <IconButton title={t('common.reload')} onClick={() => void reload()}>
            <RefreshCw className={cx('size-4', loading && 'animate-spin')} />
          </IconButton>
        }
      >
        {t('approvals.title')} {list.length ? `(${list.length})` : ''}
      </SectionTitle>
      {data && !data.ok ? (
        <div className="text-[13px] text-bad">{data.error}</div>
      ) : list.length === 0 ? (
        <Card className="p-4 text-[13px] text-muted">{loading ? t('common.loading') : t('approvals.empty')}</Card>
      ) : (
        <div className="space-y-2">
          {list.map((a) => (
            <Card key={a.id} className="flex items-start gap-3 p-3">
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warn" />
              <div className="min-w-0 flex-1">
                <div className="selectable font-mono text-[13px] font-medium break-all">{a.title}</div>
                <div className="mt-0.5 text-[12px] text-muted">
                  {a.sandbox_name ? `${t('approvals.sandbox', { name: a.sandbox_name })} · ` : ''}
                  {fmtRelative(a.created_at)}
                </div>
                {a.detail && <pre className="selectable mt-1 whitespace-pre-wrap font-mono text-[11.5px] text-muted">{a.detail}</pre>}
              </div>
              <div className="flex shrink-0 gap-1.5">
                {a.options.map((o) => (
                  <Button
                    key={o.id}
                    size="sm"
                    variant={o.id === 'allow' ? 'primary' : 'default'}
                    onClick={async () => {
                      const r = await act(
                        'approval',
                        t('approvals.label', { option: o.label }),
                        () => api.approvalRespond(a.id, o.id),
                        `${a.title}: ${o.label}`
                      )
                      if (r.ok) void reload()
                    }}
                  >
                    {o.label}
                  </Button>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

export function PortsPanel({ sb }: { sb: Sandbox }) {
  const { act } = useStore()
  const { t } = useI18n()
  const [spec, setSpec] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <div>
      <SectionTitle>{t('ports.title')}</SectionTitle>
      <Card className="p-3">
        {sb.ports.length === 0 ? (
          <div className="pb-3 text-[13px] text-muted">{t('ports.none')}</div>
        ) : (
          <div className="mb-3 space-y-1.5">
            {sb.ports.map((p) => (
              <div key={portSpecOf(p) + p.host_ip} className="flex items-center gap-2 rounded-md bg-surface-2 px-3 py-1.5">
                <Cable className="size-4 text-accent" />
                <span className="selectable flex-1 font-mono text-[12.5px]">
                  {p.host_ip ?? '127.0.0.1'}:{portLabel(p)}
                </span>
                {p.host_port && sb.status === 'running' && (
                  <a className="text-[12px] text-accent hover:underline" href={`http://localhost:${p.host_port}`} target="_blank" rel="noreferrer">
                    {t('ports.open')}
                  </a>
                )}
                <IconButton
                  title={t('ports.remove')}
                  onClick={() =>
                    void act(
                      `port:${sb.name}`,
                      t('ports.removeLabel', { spec: portSpecOf(p) }),
                      () => api.portUnpublish(sb.name, portSpecOf(p)),
                      t('ports.removed', { spec: portSpecOf(p) })
                    )
                  }
                >
                  <Trash2 className="size-4" />
                </IconButton>
              </div>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <input
            className={`${inputCls} flex-1 font-mono text-[12.5px]`}
            placeholder="8080  ·  3000:8080  ·  0.0.0.0:3000:8080/tcp"
            value={spec}
            onChange={(e) => setSpec(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && document.getElementById(`pub-${sb.name}`)?.click()}
          />
          <Button
            id={`pub-${sb.name}`}
            variant="primary"
            busy={busy}
            disabled={!spec.trim()}
            icon={<Plus className="size-4" />}
            onClick={async () => {
              setBusy(true)
              const r = await act(
                `port:${sb.name}`,
                t('ports.publishLabel', { spec }),
                () => api.portPublish(sb.name, spec.trim()),
                t('ports.published', { spec })
              )
              setBusy(false)
              if (r.ok) setSpec('')
            }}
          >
            {t('ports.publish')}
          </Button>
        </div>
        <RiskNote notes={spec.trim() && portExposed(spec) ? [t('risk.port', { spec: spec.trim() })] : []} />
        <div className="mt-2 text-[11.5px] text-muted">{t('ports.hint')}</div>
      </Card>
    </div>
  )
}

/** Copy a sandbox's own rules to another sandbox, one sbx call per rule; what fails is reported at the end. */
function useCopyRules(from: string, rules: PolicyRule[]) {
  const { act, sandboxes } = useStore()
  const { t } = useI18n()
  const dialogs = useDialogs()
  const others = sandboxes.filter((s) => s.name !== from)
  return () => {
    const choice = { target: others[0]?.name ?? '' }
    dialogs.open({
      kind: 'confirm',
      title: t('rules.copyTitle', { name: from }),
      confirmLabel: t('rules.copyConfirm'),
      body: (
        <div className="space-y-3 text-[13px]">
          <div>{t('rules.copyBody', { count: rules.length })}</div>
          <Select
            defaultValue={choice.target}
            ariaLabel={t('rules.copyTarget')}
            onChange={(v) => (choice.target = v)}
            options={others.map((o) => ({ value: o.name, label: o.name }))}
          />
          <div className="text-[12px] text-muted">{t('rules.copyHint')}</div>
        </div>
      ),
      onConfirm: () => {
        const target = choice.target
        if (!target) return
        void act(
          'policy',
          t('rules.copyLabel', { target }),
          async () => {
            const failed: string[] = []
            for (const r of rules) {
              const res = await api.policyAdd(r.decision === 'deny' ? 'deny' : 'allow', r.resources.join(','), target)
              if (!res.ok) failed.push(`${r.decision} ${r.resources.join(',')}: ${res.error ?? res.stderr}`.trim())
            }
            return failed.length
              ? { ok: false, code: 1, stdout: '', stderr: failed.join('\n'), error: failed.join('\n') }
              : { ok: true, code: 0, stdout: '', stderr: '' }
          },
          t('rules.copied', { count: rules.length, target })
        )
      }
    })
  }
}

/** The network mode of one sandbox: follow the global policy, allow every host, or block every host. */
function NetModeCard({ sb, rules, onChanged }: { sb: Sandbox; rules: PolicyRule[]; onChanged: () => void }) {
  const { act } = useStore()
  const { t } = useI18n()
  const dialogs = useDialogs()
  const mode = detectNetMode(rules, sb.name)
  const apply = (next: NetMode) =>
    void act('policy', t('netmode.set', { name: sb.name }), () => api.sandboxNetMode(sb.name, next), t('netmode.done', { name: sb.name })).then(onChanged)
  const choose = (next: NetMode) => {
    if (next === mode) return
    if (next === 'global') return apply(next)
    const allow = next === 'allow'
    dialogs.open({
      kind: 'confirm',
      title: t(allow ? 'netmode.allowTitle' : 'netmode.denyTitle', { name: sb.name }),
      confirmLabel: t(allow ? 'netmode.allowConfirm' : 'netmode.denyConfirm'),
      danger: allow,
      body: (
        <Callout tone={allow ? 'bad' : 'warn'} icon={<ShieldAlert className={allow ? 'size-4 text-bad' : 'size-4 text-warn'} />}>
          <Rich text={t(allow ? 'netmode.allowBody' : 'netmode.denyBody', { name: sb.name })} />
        </Callout>
      ),
      onConfirm: () => apply(next)
    })
  }
  const globalMode = t(`netmode.g.${detectGlobalMode(rules)}`)
  return (
    <div>
      <SectionTitle>{t('netmode.title')}</SectionTitle>
      <Card className="space-y-2.5 p-3">
        <Segmented<NetMode>
          value={mode}
          onChange={choose}
          options={[
            { value: 'global', label: t('netmode.global') },
            { value: 'allow', label: t('netmode.allow') },
            { value: 'deny', label: t('netmode.deny') }
          ]}
        />
        <div className="text-[12.5px] text-muted">
          <Rich text={t(`netmode.hint.${mode}`, { global: t('netmode.globalNow', { mode: globalMode }) })} />
        </div>
      </Card>
    </div>
  )
}

/** `sudo apt install` needs the Debian mirror: says whether it is reachable and opens it for this sandbox on request. */
function AptCard({ sb, rules, onChanged }: { sb: Sandbox; rules: PolicyRule[]; onChanged: () => void }) {
  const { act } = useStore()
  const { t } = useI18n()
  const dialogs = useDialogs()
  const access = aptAccess(rules, sb.name)
  const allow = () =>
    dialogs.open({
      kind: 'confirm',
      title: t('apt.confirmTitle', { name: sb.name }),
      confirmLabel: t('apt.confirm'),
      body: (
        <Callout tone="warn" icon={<ShieldAlert className="size-4 text-warn" />}>
          <Rich text={t('apt.confirmBody', { name: sb.name, host: APT_HOST })} />
        </Callout>
      ),
      onConfirm: () =>
        void act('policy', t('rule.addLabel', { rule: APT_HOST }), () => api.policyAdd('allow', APT_HOST, sb.name), t('apt.done', { name: sb.name })).then(
          onChanged
        )
    })
  return (
    <div>
      <SectionTitle>{t('apt.title')}</SectionTitle>
      <Card className="flex items-center gap-3 p-3">
        <div className="min-w-0 flex-1 text-[12.5px] text-muted">
          <Rich text={t(`apt.${access}`, { host: APT_HOST })} />
        </div>
        {access === 'closed' && (
          <Button size="sm" variant="primary" onClick={allow}>
            {t('apt.allow')}
          </Button>
        )}
        {access === 'open' && <Badge tone="ok">{t('apt.ready')}</Badge>}
      </Card>
    </div>
  )
}

/** Network section inside a sandbox's detail page. */
export function SandboxNetwork({ sb }: { sb: Sandbox }) {
  const { go, sandboxes } = useStore()
  const { t } = useI18n()
  const { data, loading, reload } = useLoader(() => api.policyList(sb.name), [sb.name])
  const remove = useRemoveRule(sb.name, () => void reload())
  const vmRules = (data?.rules ?? []).filter((r) => !isGlobal(r))
  const globalRules = (data?.rules ?? []).filter(isGlobal)
  const [showGlobal, setShowGlobal] = useState(false)
  const copyRules = useCopyRules(sb.name, vmRules)
  return (
    <div className="space-y-6">
      <NetModeCard sb={sb} rules={data?.rules ?? []} onChanged={() => void reload()} />
      {data?.ok && <AptCard sb={sb} rules={data.rules} onChanged={() => void reload()} />}
      <div>
        <SectionTitle
          right={
            <>
              <Button
                size="sm"
                variant="subtle"
                icon={<Copy className="size-3.5" />}
                disabled={vmRules.length === 0 || sandboxes.length < 2}
                onClick={copyRules}
              >
                {t('rules.copy')}
              </Button>
              <IconButton title={t('common.reload')} onClick={() => void reload()}>
                <RefreshCw className={cx('size-4', loading && 'animate-spin')} />
              </IconButton>
            </>
          }
        >
          {t('net.vmRules')}
        </SectionTitle>
        <Card className="overflow-hidden">
          {data && !data.ok ? <div className="p-3 text-bad">{data.error}</div> : <RulesTable rules={vmRules} onRemove={remove} />}
          <div className="border-t border-line bg-surface-2/50 p-3">
            <AddRule sandbox={sb.name} onAdded={() => void reload()} />
          </div>
        </Card>
      </div>
      <div>
        <SectionTitle
          right={
            <>
              <Button size="sm" variant="subtle" onClick={() => setShowGlobal((s) => !s)}>
                {showGlobal ? t('net.hide') : t('net.show', { n: globalRules.length })}
              </Button>
              <Button size="sm" variant="subtle" icon={<Globe className="size-3.5" />} onClick={() => go({ page: 'network' })}>
                {t('net.editGlobal')}
              </Button>
            </>
          }
        >
          {t('net.globalForAll')}
        </SectionTitle>
        {showGlobal && (
          <Card className="overflow-hidden opacity-90">
            <RulesTable rules={globalRules} />
          </Card>
        )}
      </div>
      <PortsPanel sb={sb} />
      {detectNetMode(data?.rules ?? [], sb.name) === 'deny' && (
        <Callout tone="warn" icon={<Ban className="size-4 text-warn" />}>
          {t('netmode.denyNotice')}
        </Callout>
      )}
      <ApprovalsView sandbox={sb.name} />
      <PolicyLogView sandbox={sb.name} onChanged={() => void reload()} />
    </div>
  )
}

/** Global network page. */
export function NetworkPage() {
  const { sandboxes } = useStore()
  const { t } = useI18n()
  const { data, loading, reload } = useLoader(() => api.policyList(), [])
  const removeGlobal = useRemoveRule(undefined, () => void reload())
  const rules = data?.rules ?? []
  const globalRules = rules.filter(isGlobal)
  const byVm = new Map<string, PolicyRule[]>()
  for (const r of rules.filter((r) => !isGlobal(r))) {
    const fromScope = r.scope.startsWith('sandbox:') ? r.scope.replace(/^sandbox:/, '') : ''
    const k = fromScope || (r.sandbox_id ? (sandboxes.find((s) => s.id === r.sandbox_id)?.name ?? r.sandbox_id) : r.scope)
    byVm.set(k, [...(byVm.get(k) ?? []), r])
  }
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 page-x pb-4 pt-5">
        <div className="flex-1">
          <h1 className="text-[22px] font-semibold">{t('net.title')}</h1>
          <div className="text-[12.5px] text-muted">{t('net.subtitle')}</div>
        </div>
        <Button icon={<RefreshCw className={cx('size-4', loading && 'animate-spin')} />} onClick={() => void reload()}>
          {t('common.reload')}
        </Button>
      </div>
      <div className="min-h-0 flex-1 space-y-6 overflow-auto page-x pb-6">
        <ApprovalsView />
        <div>
          <SectionTitle>{t('net.vmRulesAll')}</SectionTitle>
          {byVm.size === 0 ? (
            <Card className="p-4 text-[13px] text-muted">{loading ? t('common.loading') : t('net.noVmRules')}</Card>
          ) : (
            <div className="space-y-3">
              {[...byVm.entries()].map(([vm, rs]) => (
                <VmRules key={vm} vm={vm} rules={rs} exists={sandboxes.some((s) => s.name === vm)} reload={() => void reload()} />
              ))}
            </div>
          )}
        </div>
        <div>
          <SectionTitle>
            <span className="inline-flex items-center gap-1.5">
              <Globe className="size-3.5" /> {t('net.global')}
            </span>
          </SectionTitle>
          <div className="mb-2">
            <Callout tone="warn" icon={<TriangleAlert className="size-4 text-warn" />}>
              <Rich text={t('net.globalWarn')} />
            </Callout>
          </div>
          <Card className="overflow-hidden">
            {data && !data.ok ? <div className="p-3 text-bad">{data.error}</div> : <RulesTable rules={globalRules} onRemove={removeGlobal} />}
            <div className="border-t border-line bg-surface-2/50 p-3">
              <AddRule onAdded={() => void reload()} />
            </div>
          </Card>
        </div>
        <PolicyLogView onChanged={() => void reload()} />
      </div>
    </div>
  )
}

function VmRules({ vm, rules, exists, reload }: { vm: string; rules: PolicyRule[]; exists: boolean; reload: () => void }) {
  const remove = useRemoveRule(vm, reload)
  const { go } = useStore()
  const { t } = useI18n()
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2 border-b border-line bg-surface-2/50 px-3 py-2">
        <ShieldCheck className="size-4 text-accent" />
        <span className="flex-1 font-semibold">{vm}</span>
        {exists && (
          <Button size="sm" variant="subtle" onClick={() => go({ page: 'detail', name: vm, tab: 'network' })}>
            {t('net.toSandbox')}
          </Button>
        )}
      </div>
      <RulesTable rules={rules} onRemove={remove} />
    </Card>
  )
}
