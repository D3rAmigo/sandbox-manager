import type { SetupCheck } from './types'

/**
 * What the setup checks say about sign-in and the global policy. A check that sbx skipped
 * (for example "Skipped: Daemon failed") is neither passed nor failed: it is unverified and
 * must not be shown as done, or a machine that is not signed in looks signed in.
 */
export type CheckState = 'ok' | 'unverified' | 'bad'

export function checkState(c?: SetupCheck): CheckState {
  if (!c) return 'ok' // older sbx without this check
  if (c.status === 'pass') return 'ok'
  if (c.status === 'skip') return 'unverified'
  return 'bad'
}
