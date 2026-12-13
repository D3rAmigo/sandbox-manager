import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { RecreatePlan } from '@shared/types'

/** How many backups are kept; older ones are removed so the folder cannot grow without bound. */
export const PLAN_BACKUPS_KEPT = 20

/**
 * Writes the plan of a sandbox that is about to be deleted and re-created to disk, so its settings
 * survive a failed `sbx create`. Returns the file path, or null when it could not be written
 * (the caller goes on: the backup is a safety net, not a precondition).
 */
export function savePlanBackup(dir: string, plan: RecreatePlan, now: Date = new Date()): string | null {
  try {
    mkdirSync(dir, { recursive: true })
    // Time first, so a plain sort is chronological.
    const stamp = now.toISOString().replace(/[:.]/g, '-')
    const file = join(dir, `${stamp}-${plan.create.name}.json`)
    writeFileSync(file, `${JSON.stringify(plan, null, 2)}\n`, { mode: 0o600 })
    const old = readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .sort()
      .reverse()
      .slice(PLAN_BACKUPS_KEPT)
    for (const f of old) rmSync(join(dir, f), { force: true })
    return file
  } catch {
    return null
  }
}
