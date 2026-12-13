import { desktopPort } from '@shared/desktop'
import type { CmdResult, Sandbox } from '@shared/types'
import { api } from './util'

const KEY = 'desktopSandboxes'

/** Names of desktop sandboxes created here; a stopped sandbox may not list its ports. */
function known(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function rememberDesktop(name: string): void {
  const names = known()
  if (!names.includes(name)) localStorage.setItem(KEY, JSON.stringify([...names, name]))
}

export function isDesktop(sb: Sandbox): boolean {
  return desktopPort(sb.ports) !== null || known().includes(sb.name)
}

/** desktopOpen as a CmdResult, for act(). */
export async function openDesktop(name: string): Promise<CmdResult> {
  const r = await api.desktopOpen(name)
  return r.ok ? { ok: true, code: 0, stdout: '', stderr: '' } : { ok: false, code: null, stdout: '', stderr: r.error }
}

/** Drops a name when its sandbox is deleted here, so a later shell sandbox with the same name gets no Desktop button. */
export function forgetDesktop(name: string): void {
  const names = known()
  if (names.includes(name)) localStorage.setItem(KEY, JSON.stringify(names.filter((n) => n !== name)))
}
