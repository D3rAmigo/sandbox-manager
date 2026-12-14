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
