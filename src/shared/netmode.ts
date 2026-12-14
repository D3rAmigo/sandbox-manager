// A sandbox-wide network mode, made of one `**` rule scoped to that sandbox. sbx has no per-sandbox
// mode of its own: the global policy (wizard) sets the base, and a sandbox-scoped rule on every host
// is the only way to open or close one sandbox as a whole.

import type { PolicyRule } from './types'

/** `global`: no sandbox-wide rule. `allow`: every host allowed. `deny`: every host blocked, no exceptions. */
export type NetMode = 'global' | 'allow' | 'deny'
export const NET_MODES: NetMode[] = ['global', 'allow', 'deny']

/** What the global policy looks like, judged from its rules (the wizard's three choices). */
export type GlobalMode = 'allow-all' | 'balanced' | 'deny-all'

/**
 * The sandbox-wide rules of one sandbox: network rules for exactly `**`, scoped to this sandbox and added
 * locally. Rules from kits, organizations and anything global never count: they are not ours to change.
 */
export function sandboxStarRules(rules: PolicyRule[], sandbox: string): PolicyRule[] {
  return rules.filter(
    (r) =>
      r.scope === `sandbox:${sandbox}` &&
      r.resource_type === 'network' &&
      (r.layer === undefined || r.layer === 'local') &&
      r.editable !== false &&
      r.resources.length === 1 &&
      r.resources[0] === '**' &&
      (r.decision === 'allow' || r.decision === 'deny')
  )
}

/** A block wins over an allow, whatever else is there, so it decides the mode. */
export function detectNetMode(rules: PolicyRule[], sandbox: string): NetMode {
  const star = sandboxStarRules(rules, sandbox)
  if (star.some((r) => r.decision === 'deny')) return 'deny'
  if (star.some((r) => r.decision === 'allow')) return 'allow'
  return 'global'
}

/** The base policy: an allow rule for every host is allow-all, the built-in lists are balanced, nothing is deny-all. */
export function detectGlobalMode(rules: PolicyRule[]): GlobalMode {
  const global = rules.filter((r) => r.scope === 'global' && r.resource_type === 'network' && r.decision === 'allow')
  if (global.some((r) => r.resources.includes('**'))) return 'allow-all'
  if (global.some((r) => r.name.startsWith('default-') || r.resources.length > 0)) return 'balanced'
  return 'deny-all'
}

/**
 * The Debian mirror of the sandbox images (Debian 13). `sudo` works in a sandbox without a password,
 * but the network policy blocks this host by default, so `apt` ends in "403 Forbidden" until it is allowed.
 * The security updates come from the same host.
 */
export const APT_HOST = 'deb.debian.org'

/** Does a rule's resource (`host`, `*.host`, `host:port`, `**`) cover this host? */
export function resourceCovers(resource: string, host: string): boolean {
  const r = resource.trim().toLowerCase().replace(/:\d+$/, '')
  if (r === '**' || r === '*') return true
  if (r.startsWith('*.')) return host === r.slice(2) || host.endsWith(r.slice(1))
  return r === host
}

/** `open`: apt can reach its mirror. `closed`: a rule for the mirror is missing. `blocked`: a block rule wins. */
export type AptAccess = 'open' | 'closed' | 'blocked'

export function aptAccess(rules: PolicyRule[], sandbox: string): AptAccess {
  const applies = rules.filter((r) => r.resource_type === 'network' && (r.scope === 'global' || r.scope === `sandbox:${sandbox}`))
  const covers = (r: PolicyRule) => r.resources.some((x) => resourceCovers(x, APT_HOST))
  if (applies.some((r) => r.decision === 'deny' && covers(r))) return 'blocked'
  if (applies.some((r) => r.decision === 'allow' && covers(r))) return 'open'
  return 'closed'
}
