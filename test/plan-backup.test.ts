import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { RecreatePlan } from '@shared/types'
import { afterAll, describe, expect, it } from 'vitest'
import { PLAN_BACKUPS_KEPT, savePlanBackup } from '../src/main/planBackup'

const root = mkdtempSync(join(tmpdir(), 'sbxm-plan-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

const plan = (name: string): RecreatePlan => ({
  create: { name, agent: 'claude', workspace: 'C:\\work', extraWorkspaces: [], ports: ['3000:3000'] },
  rules: [{ decision: 'allow', resources: 'example.org' }],
  notes: []
})

describe('savePlanBackup', () => {
  it('writes the plan as JSON into a folder it creates', () => {
    const dir = join(root, 'a', 'backups')
    const file = savePlanBackup(dir, plan('demo'), new Date('2026-12-13T10:20:30.456Z'))
    expect(file).toBe(join(dir, '2026-12-13T10-20-30-456Z-demo.json'))
    expect(JSON.parse(readFileSync(file as string, 'utf8'))).toEqual(plan('demo'))
  })

  it('keeps only the newest backups', () => {
    const dir = join(root, 'b')
    for (let i = 0; i < PLAN_BACKUPS_KEPT + 5; i++) savePlanBackup(dir, plan('demo'), new Date(Date.UTC(2026, 0, 1, 0, 0, i)))
    const files = readdirSync(dir).sort()
    expect(files).toHaveLength(PLAN_BACKUPS_KEPT)
    // The five oldest are gone, the newest is still there.
    expect(files[0]).toContain('00-00-05')
    expect(files.at(-1)).toContain(`00-00-${PLAN_BACKUPS_KEPT + 4}`)
  })

  it('returns null instead of throwing when the folder cannot be created', () => {
    // A path below a regular file can never be a folder.
    const file = join(root, 'plain.txt')
    writeFileSync(file, 'x')
    expect(savePlanBackup(join(file, 'sub'), plan('x'))).toBeNull()
  })
})
