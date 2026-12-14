import { describe, expect, it, vi } from 'vitest'

// The native terminal module is not needed to build argument lists.
vi.mock('@lydell/node-pty', () => ({ spawn: vi.fn() }))

const { PtyManager } = await import('../src/main/pty')
const { defaultTarget } = await import('../src/main/sbx')
const { ValidationError } = await import('../src/main/validate')

type Req = Parameters<typeof PtyManager.argsFor>[0]
const req = (r: Omit<Req, 'cols' | 'rows'>): Req => ({ cols: 80, rows: 24, ...r })

describe('PtyManager.argsFor', () => {
  it('starts the agent by name', () => {
    expect(PtyManager.argsFor(req({ kind: 'agent', sandbox: 'demo' })).args).toEqual(['run', '--name', 'demo'])
  })
  it('passes --continue to the agent, not to sbx', () => {
    expect(PtyManager.argsFor(req({ kind: 'agent-continue', sandbox: 'demo' })).args).toEqual(['run', '--name', 'demo', '--', '--continue'])
  })
  it('opens shells', () => {
    expect(PtyManager.argsFor(req({ kind: 'shell', sandbox: 'demo' })).args).toEqual(['exec', '-it', 'demo', 'bash'])
    expect(PtyManager.argsFor(req({ kind: 'shell-root', sandbox: 'demo' })).args).toEqual(['exec', '-it', '-u', 'root', 'demo', 'bash'])
  })
  it('keeps a custom command as one argument', () => {
    const r = PtyManager.argsFor(req({ kind: 'custom', sandbox: 'demo', command: 'echo "a b"; ls' }))
    expect(r.args).toEqual(['exec', '-it', 'demo', 'bash', '-lc', 'echo "a b"; ls'])
  })
  it('passes agent options after --', () => {
    expect(PtyManager.argsFor(req({ kind: 'agent-args', sandbox: 'demo', args: '--model "big one"' })).args).toEqual([
      'run',
      '--name',
      'demo',
      '--',
      '--model',
      'big one'
    ])
  })
  it('OpenAI sign-in is global', () => {
    expect(PtyManager.argsFor(req({ kind: 'openai-oauth', sandbox: '' }))).toMatchObject({ args: ['secret', 'set', 'openai', '--oauth'], global: true })
  })
  it('sign-in is global and needs no sandbox', () => {
    expect(PtyManager.argsFor(req({ kind: 'login', sandbox: '' }))).toMatchObject({ args: ['login'], global: true })
  })
  it('local gateway: token via secret store, header only references it, loopback address only', () => {
    expect(PtyManager.argsFor(req({ kind: 'mcp-gateway-secret', sandbox: '', mcpName: 'local-mcp' }))).toMatchObject({
      args: ['secret', 'set', 'mcp:local-mcp:gw-token'],
      global: true
    })
    expect(PtyManager.argsFor(req({ kind: 'mcp-gateway-add', sandbox: '', mcpName: 'local-mcp', mcpPort: 8080 })).args).toEqual([
      'mcp',
      'add',
      'local-mcp',
      '--url',
      'http://127.0.0.1:8080/mcp',
      '--header',
      // biome-ignore lint/suspicious/noTemplateCurlyInString: sbx reads the literal ${name} placeholder itself
      'Authorization: Bearer ${gw-token}',
      '--skip-ssrf-check'
    ])
    expect(() => PtyManager.argsFor(req({ kind: 'mcp-gateway-add', sandbox: '', mcpName: 'x', mcpPort: 80 }))).toThrow()
    expect(() => PtyManager.argsFor(req({ kind: 'mcp-gateway-secret', sandbox: '', mcpName: '../x' }))).toThrow()
  })
  it('rejects bad sandbox names and unknown kinds', () => {
    expect(() => PtyManager.argsFor(req({ kind: 'shell', sandbox: '--help' }))).toThrow(ValidationError)
    expect(() => PtyManager.argsFor(req({ kind: 'nope' as never, sandbox: 'demo' }))).toThrow(ValidationError)
  })
})

describe('defaultTarget', () => {
  it.each([
    ['C:\\Users\\me\\project', '/c/Users/me/project'],
    ['D:/data/', '/d/data'],
    ['/already/unix', '/already/unix']
  ])('%s -> %s', (host, target) => {
    expect(defaultTarget(host)).toBe(target)
  })
})
