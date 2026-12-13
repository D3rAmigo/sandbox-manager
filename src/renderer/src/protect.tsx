import { Lock } from 'lucide-react'
import { useCallback, useSyncExternalStore } from 'react'
import { Badge } from './components/ui'
import { useI18n } from './i18n'

// Sandboxes the user marked as protected (for example one that runs something important). The mark
// lives in this app only: Delete, Re-create and cleanup refuse such a sandbox, and Stop asks first.
// It does not change anything in sbx, so commands typed in a terminal are not affected.

const KEY = 'protectedSandboxes'

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

let names = read()
const listeners = new Set<() => void>()

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function isProtected(name: string): boolean {
  return names.includes(name)
}

export function setProtected(name: string, on: boolean): void {
  if (names.includes(name) === on) return
  names = on ? [...names, name] : names.filter((n) => n !== name)
  try {
    localStorage.setItem(KEY, JSON.stringify(names))
  } catch {
    // Storage full or blocked: the mark then only lasts until the app closes.
  }
  for (const l of listeners) l()
}

/** Re-renders when a mark changes. */
export function useProtected(): { has: (name: string) => boolean; toggle: (name: string) => void; names: string[] } {
  const list = useSyncExternalStore(subscribe, () => names)
  const has = useCallback((name: string) => list.includes(name), [list])
  const toggle = useCallback((name: string) => setProtected(name, !names.includes(name)), [])
  return { has, toggle, names: list }
}

export function ProtectedBadge({ name }: { name: string }) {
  const { has } = useProtected()
  const { t } = useI18n()
  if (!has(name)) return null
  return (
    <span title={t('protect.hint')}>
      <Badge tone="warn">
        <Lock className="size-3" />
        {t('protect.badge')}
      </Badge>
    </span>
  )
}
