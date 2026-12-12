import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import * as v from '../src/main/validate'

const dir = mkdtempSync(join(tmpdir(), 'sbxm-test-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('sandboxName', () => {
  it.each(['ab', 'my-project', 'a.b-c', 'x'.repeat(63)])('accepts %s', (n) => {
    expect(v.sandboxName(n)).toBe(n)
  })
  it.each(['a', '-flag', 'a_b', 'a b', 'ends-', 'default', 'x'.repeat(64), 42, undefined])('rejects %s', (n) => {
    expect(() => v.sandboxName(n)).toThrow(v.ValidationError)
  })
})

describe('agentName', () => {
  it('accepts a listed agent', () => expect(v.agentName('claude', ['claude', 'shell'])).toBe('claude'))
  it('rejects an unlisted agent', () => expect(() => v.agentName('other', ['claude'])).toThrow(v.ValidationError))
  it('rejects flags', () => expect(() => v.agentName('--rm', [])).toThrow(v.ValidationError))
})

describe('workspace paths', () => {
  it('accepts an existing absolute folder', () => expect(v.workspace(dir)).toBe(dir))
  it('rejects relative paths', () => expect(() => v.workspace('relative\\path')).toThrow(v.ValidationError))
  it('rejects missing folders', () => expect(() => v.workspace(join(dir, 'missing'))).toThrow(v.ValidationError))
  it('keeps target and :ro of extra workspaces', () => {
    expect(v.extraWorkspace(`${dir}:/docs:ro`)).toBe(`${dir}:/docs:ro`)
    expect(v.extraWorkspace(`${dir}:ro`)).toBe(`${dir}:ro`)
  })
})

describe('resources', () => {
  it('normalizes a list', () => expect(v.resources(' a.com , *.b.org ')).toBe('a.com,*.b.org'))
  it.each(['', ',', '-x', 'a.com;rm', 'a b'])('rejects %s', (r) => {
    expect(() => v.resources(r)).toThrow(v.ValidationError)
  })
})

describe('small values', () => {
  it.each(['3000', '8080:3000', '127.0.0.1:8080:3000', '3000/udp', '[::1]:80:80'])('port %s', (p) => {
    expect(v.portSpec(p)).toBe(p)
  })
  it.each(['', 'abc', '-p', '1:2:3:4'])('rejects port %s', (p) => expect(() => v.portSpec(p)).toThrow(v.ValidationError))
  it('cpus', () => {
    expect(v.cpus('')).toBeUndefined()
    expect(v.cpus('4')).toBe(4)
    expect(() => v.cpus('1.5')).toThrow(v.ValidationError)
  })
  it('memory', () => {
    expect(v.memory('8g')).toBe('8g')
    expect(() => v.memory('lots')).toThrow(v.ValidationError)
  })
  it('template refuses flags', () => expect(() => v.template('--privileged')).toThrow(v.ValidationError))
  it('id refuses flags', () => expect(() => v.id('-rf')).toThrow(v.ValidationError))
  it('command refuses NUL bytes', () => expect(() => v.command('ls\0')).toThrow(v.ValidationError))
  it('decision', () => expect(() => v.decision('maybe')).toThrow(v.ValidationError))
})

describe('agentArgs', () => {
  it.each([
    ['--model opus', ['--model', 'opus']],
    ['  -m   gpt-5  ', ['-m', 'gpt-5']],
    ['--prompt "fix the build" -v', ['--prompt', 'fix the build', '-v']],
    ["--name 'a b'", ['--name', 'a b']],
    ['--path C:\\work\\x', ['--path', 'C:\\work\\x']],
    ['--empty ""', ['--empty', '']]
  ])('%s', (input, out) => {
    expect(v.agentArgs(input)).toEqual(out)
  })
  it.each(['', '   ', '"open', 'a\nb', 'a\0b', 'x'.repeat(2001)])('rejects %j', (input) => {
    expect(() => v.agentArgs(input)).toThrow(v.ValidationError)
  })
})

describe('secrets', () => {
  it('accepts a listed service', () => expect(v.secretService('openai', ['openai', 'github'])).toBe('openai'))
  it.each(['other', '--force', 'Open AI', 42])('rejects service %s', (s) => {
    expect(() => v.secretService(s, ['openai'])).toThrow(v.ValidationError)
  })
  it('trims a key', () => expect(v.secretValue('  sk-abc  ')).toBe('sk-abc'))
  it.each(['', '   ', 'a\nb', 'a\rb', 'a\0b', 7])('rejects value %j', (s) => {
    expect(() => v.secretValue(s)).toThrow(v.ValidationError)
  })
})
