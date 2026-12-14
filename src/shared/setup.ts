import type { SetupCheck, SetupState } from './types'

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

/**
 * `sbx diagnose` asks GitHub for the newest sbx version without signing in, and GitHub allows only 60 such
 * requests an hour per internet address (shared with every other program). When that is used up, the
 * check answers "could not check for updates ... 403". That says nothing about the installation, so it
 * must not make the setup look unfinished.
 */
export function isUpdateCheckFailure(c: SetupCheck): boolean {
  return c.id === 'binary-version' && c.status === 'warn' && /could not check for updates/i.test(c.message)
}

/** True when the checks show nothing to do. Then looking again rarely is enough. */
export function setupIsSettled(s: SetupState | null | undefined): boolean {
  if (!s?.sbxFound || s.error) return false
  if (s.hypervisor !== undefined && s.hypervisor !== 'ok') return false
  // Sign-in and policy count as open when sbx skipped them (daemon down).
  const mustBeVerified = new Set(['authentication', 'global-network-policy'])
  return s.checks.every((c) => c.status === 'pass' || isUpdateCheckFailure(c) || (c.status === 'skip' && !mustBeVerified.has(c.id)))
}

/** How long the window may stay unchecked before a focus brings a new `sbx diagnose`. */
export const RECHECK_SETTLED_MS = 10 * 60_000
export const RECHECK_OPEN_MS = 60_000
