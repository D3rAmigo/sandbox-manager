import { type AgentInfo, agentInfo } from '@shared/agents'
import type { MessageKey } from '@shared/i18n'
import type { SecretEntry } from '@shared/types'
import { BookOpen, CircleCheck, KeyRound } from 'lucide-react'
import { Rich, useI18n } from '../i18n'
import { api } from '../util'
import { cx } from './ui'

const descKey = (id: string): MessageKey => (agentInfo(id) ? (`agent.${id}.desc` as MessageKey) : 'agent.unknown.desc')

/** Services of this agent that have a stored secret (global or for the given sandbox). */
export function storedServices(info: AgentInfo | undefined, secrets: SecretEntry[], sandbox?: string): string[] {
  if (!info) return []
  return info.services.filter((svc) =>
    secrets.some((s) => s.service === svc && (!s.sandbox || s.sandbox === sandbox) && (!s.oauth || info.oauth?.includes(svc)))
  )
}

/** What the agent is, what access it needs and whether that access is already stored. */
export function AgentNotes({ id, secrets }: { id: string; secrets: SecretEntry[] }) {
  const { t } = useI18n()
  const info = agentInfo(id)
  const stored = storedServices(info, secrets)
  const needsKey = info && (info.access === 'key' || info.access === 'key-or-signin' || info.access === 'providers')
  return (
    <div className="space-y-2 rounded-lg border border-line bg-surface-2/60 p-3 text-[12.5px] leading-relaxed">
      <div>
        <Rich text={t(descKey(id))} />
      </div>
      {info && (
        <div>
          <Rich text={t(`agent.access.${info.access}` as MessageKey, { services: info.services.join(', ') })} />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {needsKey &&
          (stored.length ? (
            <span className="inline-flex items-center gap-1.5 text-ok">
              <CircleCheck className="size-3.5" /> {t('agent.hasKey', { services: stored.join(', ') })}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-muted">
              <KeyRound className="size-3.5" /> {t('agent.noKey')}
            </span>
          ))}
        {info && (
          <button type="button" className="inline-flex items-center gap-1.5 text-accent hover:underline" onClick={() => api.openExternal(info.docs)}>
            <BookOpen className="size-3.5" /> {t('agent.docs')}
          </button>
        )}
      </div>
    </div>
  )
}

/** Agent choice as cards; the list itself comes from sbx. */
export function AgentPicker({ agents, value, onChange, secrets }: { agents: string[]; value: string; onChange: (id: string) => void; secrets: SecretEntry[] }) {
  return (
    <div>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3" role="radiogroup">
        {agents.map((id) => {
          const info = agentInfo(id)
          const ready = storedServices(info, secrets).length > 0
          return (
            // biome-ignore lint/a11y/useSemanticElements: a card-style radio; role and aria-checked describe it.
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={value === id}
              onClick={() => onChange(id)}
              className={cx(
                'flex min-w-0 flex-col items-start rounded-lg border px-2.5 py-1.5 text-left transition-colors',
                value === id ? 'border-accent bg-accent/10' : 'border-line hover:bg-surface-2'
              )}
            >
              <span className="flex w-full items-center gap-1.5 text-[13px] font-medium">
                <span className="truncate">{info?.name ?? id}</span>
                {ready && <KeyRound className="size-3 shrink-0 text-ok" />}
              </span>
              <span className="truncate text-[11.5px] text-muted">{info?.vendor ?? id}</span>
            </button>
          )
        })}
      </div>
      <div className="mt-2">
        <AgentNotes id={value} secrets={secrets} />
      </div>
    </div>
  )
}
