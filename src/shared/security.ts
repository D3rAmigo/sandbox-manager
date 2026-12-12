// Checks for settings that weaken the isolation a sandbox gives. They only warn: sbx allows
// all of them, and there are good reasons for each, but nobody should pick them by accident.

export type WorkspaceRisk = 'root' | 'home' | 'system' | 'secrets'

const norm = (p: string): string => p.trim().replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase()
/** macOS and Linux: case kept (Linux is case-sensitive), trailing slashes dropped, "/" stays "/". */
const normPosix = (p: string): string =>
  p
    .trim()
    .replace(/\/+/g, '/')
    .replace(/(.)\/$/, '$1')

/** Folders whose files the agent should not be able to read or change without a good reason. */
const SECRET_DIRS = ['.ssh', '.aws', '.azure', '.kube', '.docker', '.gnupg', '.config\\gh', 'appdata']
/** macOS and Linux: ~/.config and ~/.local/share hold tokens, keyrings and browser profiles; ~/Library on macOS too. */
const SECRET_DIRS_POSIX = ['.ssh', '.aws', '.azure', '.kube', '.docker', '.gnupg', '.config', '.local/share', '.password-store', '.mozilla', 'Library']
const SYSTEM_POSIX = /^\/(etc|usr|bin|sbin|lib|lib32|lib64|libx32|boot|dev|proc|sys|var|opt|srv|snap|root|System|Library|Applications|private|cores)(\/|$)/

/**
 * Why mounting this host folder into a sandbox is risky, or null.
 * root: a whole drive; home: the user folder or above it; system: Windows or program folders;
 * secrets: a folder that usually holds keys, tokens or browser profiles.
 */
export function workspaceRisk(path: string, home: string): WorkspaceRisk | null {
  if (home.startsWith('/')) return posixRisk(path, home)
  // Extra workspaces may carry :TARGET and :ro after the host path.
  const host = path.replace(/:ro$/i, '').replace(/(?<=.{3}):\/.*$/, '')
  const p = norm(host)
  const h = norm(home)
  if (!p) return null
  if (/^[a-z]:$/.test(p)) return 'root'
  if (h && (p === h || h.startsWith(`${p}\\`))) return 'home'
  if (/^[a-z]:\\(windows|program files|program files \(x86\)|programdata)(\\|$)/.test(p)) return 'system'
  const rel = h && p.startsWith(`${h}\\`) ? p.slice(h.length + 1) : ''
  if (rel && SECRET_DIRS.some((d) => rel === d || rel.startsWith(`${d}\\`))) return 'secrets'
  return null
}

/** workspaceRisk for macOS and Linux, where the home folder is /Users/<name> or /home/<name>. */
function posixRisk(path: string, home: string): WorkspaceRisk | null {
  const p = normPosix(path.replace(/:ro$/i, '').replace(/(?<=.):\/.*$/, ''))
  const h = normPosix(home)
  if (!p) return null
  if (p === '/') return 'root'
  if (p === h || h.startsWith(`${p}/`)) return 'home'
  if (SYSTEM_POSIX.test(p)) return 'system'
  const rel = p.startsWith(`${h}/`) ? p.slice(h.length + 1) : ''
  if (rel && SECRET_DIRS_POSIX.some((d) => rel === d || rel.startsWith(`${d}/`))) return 'secrets'
  return null
}

/** True when a port spec publishes on every network interface or a non-loopback address, not just this PC. */
export function portExposed(spec: string): boolean {
  const s = spec.trim()
  const ip = /^\[([0-9a-fA-F:]+)\]:/.exec(s)?.[1] ?? /^(\d{1,3}(?:\.\d{1,3}){3}):/.exec(s)?.[1]
  if (!ip) return false
  return !(ip.startsWith('127.') || ip === '::1')
}

/** Links the app may hand to the default browser: https, and plain http only to a port on this PC. */
export function externalUrlAllowed(url: string): boolean {
  try {
    const u = new URL(url)
    if (u.username || u.password) return false
    if (u.protocol === 'https:') return true
    return u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1') && u.port !== ''
  } catch {
    return false
  }
}
