// Sandbox-wide network mode: how it is read from the rules and that setting it never touches anything
// but this one sandbox's own `**` rules.
import type { CmdResult, PolicyRule } from '@shared/types'
import { describe, expect, it, vi } from 'vitest'
import { APT_HOST, aptAccess, detectGlobalMode, detectNetMode, type NetMode, resourceCovers, sandboxStarRules } from '../src/shared/netmode'

vi.mock('@lydell/node-pty', () => ({ spawn: vi.fn() }))
vi.mock('electron', () => ({ app: { isPackaged: true, commandLine: { hasSwitch: () => false } } }))
const { SbxService } = await import('../src/main/sbx')

const ok = (): CmdResult => ({ ok: true, code: 0, stdout: '', stderr: '' })
const bad = (stderr: string): CmdResult => ({ ok: false, code: 1, stdout: '', stderr })

// The shape `sbx policy ls --json` gives (a real answer, shortened).
const rule = (over: Partial<PolicyRule>): PolicyRule => ({
  id: 'r1',
  name: 'r1',
  scope: 'sandbox:box',
  applies_to: 'sandbox:box',
  resource_type: 'network',
  decision: 'deny',
  resources: ['**'],
  origin: 'scoped',
  layer: 'local',
  status: 'active',
  editable: true,
  sandbox_id: 'box',
  ...over
})

describe('detectNetMode', () => {
  it('is global without a sandbox-wide rule', () => {
    expect(detectNetMode([], 'box')).toBe('global')
    expect(detectNetMode([rule({ resources: ['example.com'] })], 'box')).toBe('global')
  })

  it('reads allow and block, and a block wins', () => {
    expect(detectNetMode([rule({ decision: 'allow' })], 'box')).toBe('allow')
    expect(detectNetMode([rule({})], 'box')).toBe('deny')
    expect(detectNetMode([rule({ id: 'a', decision: 'allow' }), rule({ id: 'b' })], 'box')).toBe('deny')
  })

  it('ignores other sandboxes, global rules, and rules that are not ours to change', () => {
    expect(detectNetMode([rule({ scope: 'sandbox:other', sandbox_id: 'other' })], 'box')).toBe('global')
    expect(detectNetMode([rule({ scope: 'global', applies_to: 'all' })], 'box')).toBe('global')
    expect(detectNetMode([rule({ layer: 'kit', editable: false })], 'box')).toBe('global')
    expect(detectNetMode([rule({ resource_type: 'filesystem' })], 'box')).toBe('global')
    expect(detectNetMode([rule({ resources: ['**', 'x.com'] })], 'box')).toBe('global')
  })
})

describe('detectGlobalMode', () => {
  const g = (over: Partial<PolicyRule>) => rule({ scope: 'global', applies_to: 'all', decision: 'allow', origin: 'local', sandbox_id: undefined, ...over })
  it('tells the three wizard policies apart', () => {
    expect(detectGlobalMode([])).toBe('deny-all')
    expect(detectGlobalMode([g({ name: 'default-os-packages', resources: ['archive.ubuntu.com:443'] })])).toBe('balanced')
    expect(detectGlobalMode([g({ resources: ['**'] })])).toBe('allow-all')
  })
})

describe('SbxService.sandboxNetMode', () => {
  function setup(rules: PolicyRule[], answer: (a: string[]) => CmdResult = ok) {
    const s = new SbxService()
    const calls: string[][] = []
    vi.spyOn(s, 'policyList').mockResolvedValue({ ok: true, rules })
    vi.spyOn(s, 'run').mockImplementation(async (args: string[]) => {
      calls.push(args)
      return answer(args)
    })
    return { s, calls }
  }

  it('turns a sandbox on to allow all: one allow rule for this sandbox', async () => {
    const { s, calls } = setup([])
    expect((await s.sandboxNetMode('box', 'allow')).ok).toBe(true)
    expect(calls).toEqual([['policy', 'allow', 'network', '--sandbox', 'box', '**']])
  })

  it('turns a sandbox to block all', async () => {
    const { s, calls } = setup([])
    await s.sandboxNetMode('box', 'deny')
    expect(calls).toEqual([['policy', 'deny', 'network', '--sandbox', 'box', '**']])
  })

  it('removes the opposite rule before adding, since sbx refuses both together', async () => {
    const { s, calls } = setup([rule({ id: 'old', decision: 'allow' })])
    await s.sandboxNetMode('box', 'deny')
    expect(calls.map((c) => c.slice(0, 3).join(' '))).toEqual(['policy rm network', 'policy deny network'])
    expect(calls[0]).toContain('old')
    const back = setup([rule({ id: 'blk' })])
    await back.s.sandboxNetMode('box', 'allow')
    expect(back.calls[0]).toContain('blk')
    expect(back.calls[1][1]).toBe('allow')
  })

  it('goes back to the global policy by removing only the sandbox-wide rules', async () => {
    const { s, calls } = setup([
      rule({ id: 'a', decision: 'allow' }),
      rule({ id: 'keep', resources: ['example.com'], decision: 'allow' }),
      rule({ id: 'kit', layer: 'kit', editable: false })
    ])
    await s.sandboxNetMode('box', 'global')
    expect(calls).toHaveLength(1)
    expect(calls[0]).toContain('a')
    expect(calls[0]).not.toContain('keep')
    expect(calls[0]).not.toContain('kit')
  })

  it('does nothing when the mode is already set', async () => {
    const { s, calls } = setup([rule({})])
    expect((await s.sandboxNetMode('box', 'deny')).ok).toBe(true)
    expect(calls).toEqual([])
  })

  it('puts --sandbox on every call, so nothing can reach the global policy', async () => {
    for (const [mode, rules] of [
      ['allow', [rule({ id: 'x' })]],
      ['deny', [rule({ id: 'y', decision: 'allow' })]],
      ['global', [rule({ id: 'z' })]]
    ] as [NetMode, PolicyRule[]][]) {
      const { s, calls } = setup(rules)
      await s.sandboxNetMode('box', mode)
      expect(calls.length).toBeGreaterThan(0)
      for (const c of calls) {
        const i = c.indexOf('--sandbox')
        expect(i).toBeGreaterThan(0)
        expect(c[i + 1]).toBe('box')
      }
    }
  })

  it('refuses a missing name or an unknown mode without calling sbx', async () => {
    const { s, calls } = setup([])
    await expect(s.sandboxNetMode('', 'allow')).rejects.toThrow()
    await expect(s.sandboxNetMode(undefined, 'allow')).rejects.toThrow()
    await expect(s.sandboxNetMode('--global', 'allow')).rejects.toThrow()
    await expect(s.sandboxNetMode('box', 'everything')).rejects.toThrow()
    expect(calls).toEqual([])
    expect(s.policyList).not.toHaveBeenCalled()
  })

  it('says so when the old rule is gone but the new one failed', async () => {
    const { s } = setup([rule({ id: 'old', decision: 'allow' })], (a) => (a[1] === 'deny' ? bad('boom') : ok()))
    const r = await s.sandboxNetMode('box', 'deny')
    expect(r.ok).toBe(false)
    expect(r.stderr).toContain('boom')
    expect(r.stderr.split('\n')[0]).toMatch(/global policy|globale Policy/)
  })

  it('stops at the first failed removal', async () => {
    const { s, calls } = setup([rule({ id: 'a', decision: 'allow' })], () => bad('boom'))
    const r = await s.sandboxNetMode('box', 'deny')
    expect(r.ok).toBe(false)
    expect(calls).toHaveLength(1)
  })
})

describe('sandboxStarRules', () => {
  it('only returns the sandbox-wide rules of that sandbox', () => {
    const rules = [rule({ id: 'a' }), rule({ id: 'b', scope: 'sandbox:other' }), rule({ id: 'c', resources: ['x.com'] })]
    expect(sandboxStarRules(rules, 'box').map((r) => r.id)).toEqual(['a'])
  })
})

describe('apt access (the Debian mirror)', () => {
  const allowHost = (over: Partial<PolicyRule> = {}) => rule({ decision: 'allow', resources: [APT_HOST], ...over })
  it('is closed when no rule covers the mirror', () => {
    expect(aptAccess([], 'box')).toBe('closed')
    expect(aptAccess([rule({ decision: 'allow', resources: ['github.com'] })], 'box')).toBe('closed')
  })
  it('is open with a rule for the host, a wildcard, or every host', () => {
    expect(aptAccess([allowHost()], 'box')).toBe('open')
    expect(aptAccess([allowHost({ resources: ['*.debian.org'] })], 'box')).toBe('open')
    expect(aptAccess([allowHost({ resources: ['**'] })], 'box')).toBe('open')
    expect(aptAccess([allowHost({ resources: ['deb.debian.org:443'] })], 'box')).toBe('open')
  })
  it('counts global rules, but never the rules of another sandbox', () => {
    expect(aptAccess([allowHost({ scope: 'global' })], 'box')).toBe('open')
    expect(aptAccess([allowHost({ scope: 'sandbox:other' })], 'box')).toBe('closed')
  })
  it('is blocked by a deny rule for the mirror or for everything, which wins over an allow', () => {
    expect(aptAccess([allowHost(), rule({ decision: 'deny', resources: ['**'] })], 'box')).toBe('blocked')
    expect(aptAccess([allowHost(), rule({ decision: 'deny', resources: [APT_HOST] })], 'box')).toBe('blocked')
  })
  it('matches hosts exactly, not by suffix text', () => {
    expect(resourceCovers('*.debian.org', 'deb.debian.org')).toBe(true)
    expect(resourceCovers('*.debian.org', 'evildebian.org')).toBe(false)
    expect(resourceCovers('debian.org', 'deb.debian.org')).toBe(false)
  })
})
