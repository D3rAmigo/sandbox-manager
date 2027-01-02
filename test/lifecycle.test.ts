// Lifecycle operations: policyInit, recreate, recreatePlan and mount-spec splitting.
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { splitMountSpec } from '@shared/mount'
import type { CmdResult, RecreatePlan, Sandbox } from '@shared/types'
import { afterAll, describe, expect, it, vi } from 'vitest'

vi.mock('@lydell/node-pty', () => ({ spawn: vi.fn() }))
vi.mock('electron', () => ({ app: { isPackaged: true, commandLine: { hasSwitch: () => false } } }))
const { SbxService } = await import('../src/main/sbx')

const ok = (stdout = ''): CmdResult => ({ ok: true, code: 0, stdout, stderr: '' })
const fail = (stderr = 'boom'): CmdResult => ({ ok: false, code: 1, stdout: '', stderr })

const tempDir = mkdtempSync(join(tmpdir(), 'sbxm-lifecycle-'))
afterAll(() => rmSync(tempDir, { recursive: true, force: true }))

const samplePlan = (over: Partial<RecreatePlan['create']> = {}): RecreatePlan => ({
  create: { name: 'demo', agent: 'claude', workspace: undefined, extraWorkspaces: [], ports: [], ...over },
  rules: [{ decision: 'allow', resources: 'api.example.com' }],
  notes: []
})

function service() {
  const sbx = new SbxService()
  sbx.agents = async () => ['claude', 'codex', 'shell']
  return sbx
}

describe('splitMountSpec', () => {
  it.each([
    ['C:\\Users\\demo\\proj:/work:ro', true, { host: 'C:\\Users\\demo\\proj', target: '/work', ro: true }],
    ['C:/Users/demo/proj', true, { host: 'C:/Users/demo/proj', target: null, ro: false }],
    ['C:\\:/work', true, { host: 'C:\\', target: '/work', ro: false }],
    ['/w:/work', false, { host: '/w', target: '/work', ro: false }],
    ['/w:/work:ro', undefined, { host: '/w', target: '/work', ro: true }],
    ['/:/work', false, { host: '/', target: '/work', ro: false }],
    ['/home/me/proj:ro', false, { host: '/home/me/proj', target: null, ro: true }]
  ])('%s → %j', (spec, win, want) => {
    expect(splitMountSpec(spec, win)).toEqual(want)
  })
})

describe('policyInit', () => {
  it('rejects unknown modes', async () => {
    await expect(service().policyInit('open')).rejects.toThrow()
  })

  it('refuses when policy status is missing or already passing', async () => {
    const sbx = service()
    const run = vi.fn(async () => ok())
    sbx.run = run
    sbx.setupCheck = async () => ({ sbxFound: true, sbxPath: '/usr/bin/sbx', installer: null, checks: [] })
    await expect(sbx.policyInit('balanced')).rejects.toThrow()

    sbx.setupCheck = async () => ({
      sbxFound: true,
      sbxPath: '/usr/bin/sbx',
      installer: null,
      checks: [{ id: 'global-network-policy', name: 'policy', status: 'pass', message: 'already set' }]
    })
    await expect(sbx.policyInit('balanced')).rejects.toThrow()
    expect(run).not.toHaveBeenCalled()
  })

  it('runs policy init when the check does not pass yet', async () => {
    const sbx = service()
    const run = vi.fn(async () => ok('initialized'))
    sbx.run = run
    sbx.setupCheck = async () => ({
      sbxFound: true,
      sbxPath: '/usr/bin/sbx',
      installer: null,
      checks: [{ id: 'global-network-policy', name: 'policy', status: 'fail', message: 'not set' }]
    })
    const r = await sbx.policyInit('deny-all')
    expect(r.ok).toBe(true)
    expect(run).toHaveBeenCalledWith(['policy', 'init', 'deny-all'])
  })
})

describe('recreate', () => {
  it('rejects a mismatched plan name without removing anything', async () => {
    const sbx = service()
    const remove = vi.fn(async () => ok())
    sbx.remove = remove
    await expect(sbx.recreate('other', samplePlan())).rejects.toThrow()
    expect(remove).not.toHaveBeenCalled()
  })

  it('validates the plan before removing the sandbox', async () => {
    const sbx = service()
    const remove = vi.fn(async () => ok())
    sbx.remove = remove
    await expect(sbx.recreate('demo', samplePlan({ template: '--bad' }))).rejects.toThrow()
    expect(remove).not.toHaveBeenCalled()
  })

  it('stops before create when remove fails', async () => {
    const sbx = service()
    sbx.remove = vi.fn(async () => fail('locked'))
    const create = vi.fn(async () => ok())
    sbx.create = create
    const r = await sbx.recreate('demo', samplePlan())
    expect(r.ok).toBe(false)
    expect(create).not.toHaveBeenCalled()
  })

  it('removes, creates and reapplies rules on success', async () => {
    const sbx = service()
    const order: string[] = []
    sbx.remove = vi.fn(async () => {
      order.push('rm')
      return ok()
    })
    sbx.create = vi.fn(async () => {
      order.push('create')
      return ok('created')
    })
    sbx.policyAdd = vi.fn(async () => {
      order.push('rule')
      return ok()
    })
    const r = await sbx.recreate('demo', samplePlan())
    expect(r.ok).toBe(true)
    expect(order).toEqual(['rm', 'create', 'rule'])
    expect(sbx.policyAdd).toHaveBeenCalledWith('allow', 'api.example.com', 'demo')
  })

  it('saves a plan backup before removing and mentions it if create fails', async () => {
    const backupDir = join(tempDir, 'backups')
    const sbx = service()
    sbx.planBackupDir = backupDir
    sbx.remove = vi.fn(async () => ok())
    sbx.create = vi.fn(async () => fail('image missing'))
    const r = await sbx.recreate('demo', samplePlan())
    expect(r.ok).toBe(false)
    expect(readdirSync(backupDir).length).toBe(1)
    expect(r.stderr).toContain(backupDir)
  })
})

describe('recreatePlan', () => {
  it('handles short POSIX mounts like /w:/work and keeps extra mount flags', async () => {
    const sbx = service()
    const sb: Sandbox = {
      name: 'posix-box',
      id: 'sb-1',
      agent: 'claude',
      status: 'running',
      workspaces: ['/w:/work', '/d:/docs:ro'],
      mounts: ['/w:/work', '/d:/docs:ro'],
      ports: [{ host_ip: '127.0.0.1', host_port: 8080, sandbox_port: 80, protocol: 'tcp4' }],
      cpus: 4,
      memory: '4g'
    }
    sbx.run = vi.fn(async (args: string[]) => {
      if (args[0] === 'inspect') {
        return ok(
          JSON.stringify({
            agent: 'claude',
            host_mounts: [
              { host_path: '/w', container_target: '/work', read_only: false },
              { host_path: '/d', container_target: '/docs', read_only: true }
            ]
          })
        )
      }
      return ok('[]')
    })
    sbx.list = async () => ({ health: { kind: 'ok', version: '1.0', sbxPath: '/usr/bin/sbx' }, sandboxes: [sb] })
    sbx.policyList = async () => ({
      ok: true,
      rules: [
        {
          id: 'r1',
          name: 'r1',
          scope: 'sandbox:posix-box',
          resource_type: 'network',
          decision: 'allow',
          resources: ['api.example.com'],
          provenance: { created_via: 'added' }
        }
      ]
    })
    sbx.secretList = async () => ({ ok: true, secrets: [] })

    const res = await sbx.recreatePlan('posix-box')
    expect(res.ok).toBe(true)
    expect(res.plan?.create.workspace).toBe('/w')
    expect(res.plan?.create.extraWorkspaces).toEqual(['/d:/docs:ro'])
    expect(res.plan?.create.ports).toEqual(['8080:80'])
    expect(res.plan?.rules).toEqual([{ decision: 'allow', resources: 'api.example.com' }])
  })
})
