import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import {
  gatewayPort,
  gatewayUrl,
  hostSource,
  mcpUrl,
  mountTarget,
  parseLs,
  parseNamed,
  parseStatus,
  repoPath,
  sandboxPath,
  simpleName
} from '../src/main/extras'
import { ValidationError } from '../src/main/validate'

const dir = mkdtempSync(join(tmpdir(), 'sbxm-extras-'))
const file = join(dir, 'a.txt')
writeFileSync(file, 'x')
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('sandboxPath', () => {
  it.each([
    ['/', '/'],
    ['/home/agent/', '/home/agent'],
    ['/a//b/./c', '/a/b/c'],
    ['/a/../../etc', '/etc']
  ])('normalizes %s', (p, want) => expect(sandboxPath(p)).toBe(want))
  it.each(['relative', '', '-rf', '/a\nb', '/a\0b', 7, undefined])('rejects %s', (p) => {
    expect(() => sandboxPath(p)).toThrow(ValidationError)
  })
})

describe('repoPath', () => {
  it.each(['src/a.ts', 'README.md', 'dir with space/x'])('accepts %s', (p) => expect(repoPath(p)).toBe(p))
  it.each(['', '/etc/passwd', '../x', 'a/../../b', '--output=x', 'a\nb', null])('rejects %s', (p) => {
    expect(() => repoPath(p)).toThrow(ValidationError)
  })
})

describe('hostSource', () => {
  it('accepts an existing absolute file', () => expect(hostSource(file)).toBe(file))
  it.each(['', 'relative.txt', join(dir, 'missing.txt'), '\\\\server\\share\\x', 5])('rejects %s', (p) => {
    expect(() => hostSource(p)).toThrow(ValidationError)
  })
})

describe('simpleName', () => {
  it.each(['notion', 'my_server-1', 'vol.cache', 'docker:mcp'])('accepts %s', (n) => expect(simpleName(n)).toBe(n))
  it.each(['', '-x', 'a b', '../x', 'x'.repeat(129), {}])('rejects %s', (n) => {
    expect(() => simpleName(n)).toThrow(ValidationError)
  })
})

describe('mcpUrl', () => {
  it.each(['https://mcp.notion.com/mcp', ' https://example.org ', 'dhi.io/mcp-github', 'dhi.io/org/img:1.2'])('accepts %s', (u) => {
    expect(mcpUrl(u)).toBe(u.trim())
  })
  it.each(['http://example.org', 'https://user:pw@example.org', 'file:///etc/passwd', 'javascript:alert(1)', 'dhi.io/', 'npx evil', 'https://a b', 1])(
    'rejects %s',
    (u) => {
      expect(() => mcpUrl(u)).toThrow(ValidationError)
    }
  )
})

describe('gatewayUrl', () => {
  it('builds the loopback address from the port and nothing else', () => {
    expect(gatewayUrl(8080)).toBe('http://127.0.0.1:8080/mcp')
  })
  it.each([80, 1023, 65536, 4.5, '8080', NaN, null, {}, '8080@evil.example'])('rejects the port %s', (p) => {
    expect(() => gatewayPort(p)).toThrow(ValidationError)
    expect(() => gatewayUrl(p)).toThrow(ValidationError)
  })
  it('does not widen the general address check: plain http stays refused there', () => {
    expect(() => mcpUrl('http://127.0.0.1:8080/mcp')).toThrow(ValidationError)
  })
})

describe('parseLs', () => {
  it('puts folders first and drops . and ..', () => {
    expect(parseLs('./\n../\nb.txt\r\nsrc/\na.txt\n.git/\n')).toEqual([
      { name: '.git', dir: true },
      { name: 'src', dir: true },
      { name: 'a.txt', dir: false },
      { name: 'b.txt', dir: false }
    ])
  })
})

describe('parseStatus', () => {
  it('reads branch, changes, renames and untracked files', () => {
    const out = ['## main...origin/main [ahead 1]', ' M src/a.ts', 'R  new.ts', 'old.ts', 'A  added.ts', '?? notes/todo.md', ''].join('\0')
    expect(parseStatus(out)).toEqual({
      branch: 'main',
      files: [
        { path: 'src/a.ts', status: ' M', untracked: false },
        { path: 'new.ts', status: 'R ', untracked: false },
        { path: 'added.ts', status: 'A ', untracked: false },
        { path: 'notes/todo.md', status: '??', untracked: true }
      ]
    })
  })
  it('handles a repository without commits', () => {
    expect(parseStatus('## No commits yet on main\0?? a\0').branch).toBe('main')
  })
})

describe('parseNamed', () => {
  it('reads a JSON array of objects', () => {
    expect(parseNamed('[{"name":"notion","url":"https://x","transport":"http"},{"Name":"gh"}]', null)).toEqual([
      { name: 'notion', detail: 'https://x · http' },
      { name: 'gh', detail: '' }
    ])
  })
  it('reads a wrapped list', () => expect(parseNamed('{"volumes":[{"name":"v1","size":"2 GB"}]}', null)).toEqual([{ name: 'v1', detail: '2 GB' }]))
  it('falls back to the quiet list', () =>
    expect(parseNamed('not json', 'a\n\n b \n')).toEqual([
      { name: 'a', detail: '' },
      { name: 'b', detail: '' }
    ]))
  it('returns nothing for nothing', () => expect(parseNamed(null, null)).toEqual([]))
})

describe('mountTarget', () => {
  it.each([
    ['C:\\Users\\demo\\p:/c/Users/demo/p', '/c/Users/demo/p'],
    ['C:\\docs:/docs:ro', '/docs'],
    ['/home/me/p:/home/me/p', '/home/me/p'],
    ['C:\\no-target', null],
    [undefined, null]
  ])('%s', (e, want) => expect(mountTarget(e)).toBe(want))
})
