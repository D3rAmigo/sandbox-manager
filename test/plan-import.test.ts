// Settings files: what a sandbox may be created from, and that a bad file never reaches sbx.
import type { CmdResult, RecreatePlan } from '@shared/types'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@lydell/node-pty', () => ({ spawn: vi.fn() }))
vi.mock('electron', () => ({ app: { isPackaged: true, commandLine: { hasSwitch: () => false } } }))
const { SbxService } = await import('../src/main/sbx')

const plan = (over: Partial<RecreatePlan['create']> = {}): RecreatePlan => ({
  create: { name: 'demo', agent: 'claude', workspace: undefined, extraWorkspaces: [], ports: [], ...over },
  rules: [{ decision: 'allow', resources: 'api.example.com' }],
  notes: []
})
const ok = (stdout = ''): CmdResult => ({ ok: true, code: 0, stdout, stderr: '' })

function service() {
  const sbx = new SbxService()
  sbx.agents = async () => ['claude', 'codex', 'shell']
  return sbx
}

describe('validatePlan', () => {
  it('accepts a plan as the app writes it', async () => {
    await expect(service().validatePlan(plan())).resolves.toBeUndefined()
  })

  it.each([
    ['null', null],
    ['no create', { rules: [] }],
    ['no rules list', { create: { name: 'x', agent: 'claude', extraWorkspaces: [], ports: [] } }],
    ['ports not a list', { create: { name: 'x', agent: 'claude', extraWorkspaces: [], ports: 'x' }, rules: [] }],
    ['a rule that is not an object', { ...plan(), rules: [null] }]
  ])('rejects %s', async (_label, bad) => {
    await expect(service().validatePlan(bad as unknown as RecreatePlan)).rejects.toThrow()
  })

  it('rejects an unknown agent and a name with odd characters', async () => {
    await expect(service().validatePlan(plan({ agent: 'nope' }))).rejects.toThrow()
    await expect(service().validatePlan(plan({ name: '../evil' }))).rejects.toThrow()
  })

  it('validates template names and refuses flags', async () => {
    await expect(service().validatePlan(plan({ template: 'my-tpl:1.0' }))).resolves.toBeUndefined()
    await expect(service().validatePlan(plan({ template: '--privileged' }))).rejects.toThrow()
  })
})

describe('createFromPlan', () => {
  it('does not touch a sandbox that already has the name', async () => {
    const sbx = service()
    const run = vi.fn(async () => ok())
    sbx.list = async () => ({ ok: true, sandboxes: [{ name: 'demo' }] }) as never
    sbx.create = run
    const r = await sbx.createFromPlan(plan())
    expect(r.ok).toBe(false)
    expect(run).not.toHaveBeenCalled()
  })

  it('creates, then adds the rules for that sandbox only', async () => {
    const sbx = service()
    sbx.list = async () => ({ ok: true, sandboxes: [] }) as never
    sbx.create = vi.fn(async () => ok('created'))
    const add = vi.fn(async () => ok())
    sbx.policyAdd = add
    const r = await sbx.createFromPlan(plan())
    expect(r.ok).toBe(true)
    expect(add).toHaveBeenCalledWith('allow', 'api.example.com', 'demo')
  })
})
