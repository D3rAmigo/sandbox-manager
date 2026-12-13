import { lstatSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import * as v from '../src/main/validate'
import { externalUrlAllowed, portExposed, workspaceRisk } from '../src/shared/security'

vi.mock('@lydell/node-pty', () => ({ spawn: vi.fn() }))
vi.mock('electron', () => ({ app: { isPackaged: true, commandLine: { hasSwitch: () => false } } }))
const { parseUpgrade, resolveSbxPath, allowTestHooks, wingetNotFound, present } = await import('../src/main/sbx')

const HOME = 'C:\\Users\\alex'

describe('workspaceRisk', () => {
  it.each([
    ['C:\\', 'root'],
    ['D:', 'root'],
    ['C:\\Users', 'home'],
    ['C:\\Users\\alex', 'home'],
    ['c:/users/alex/', 'home'],
    ['C:\\Windows\\System32', 'system'],
    ['C:\\Program Files\\Docker', 'system'],
    ['C:\\Users\\alex\\.ssh', 'secrets'],
    ['C:\\Users\\alex\\AppData\\Roaming\\Code', 'secrets'],
    ['C:\\Users\\alex\\.ssh:/home/agent/.ssh:ro', 'secrets'],
    ['C:\\Users\\alex\\projects\\app', null],
    ['C:\\Users\\alexander\\work', null],
    ['D:\\repos\\x:/work', null]
  ])('%s → %s', (path, risk) => {
    expect(workspaceRisk(path, HOME)).toBe(risk)
  })
})

describe('portExposed', () => {
  it.each([
    ['8080', false],
    ['3000:8080', false],
    ['127.0.0.1:3000:8080', false],
    ['[::1]:3000:8080', false],
    ['0.0.0.0:3000:8080', true],
    ['192.168.1.5:3000:8080/tcp', true],
    ['[::]:3000:8080', true]
  ])('%s → %s', (spec, exposed) => {
    expect(portExposed(spec)).toBe(exposed)
  })
})

describe('host paths', () => {
  it.each(['\\\\server\\share', '//server/share', '\\\\?\\C:\\x', '\\\\.\\pipe\\x', 'relative\\dir', 'C:relative'])('refuses %s', (p) => {
    expect(() => v.workspace(p)).toThrow(v.ValidationError)
    expect(() => v.extraWorkspace(p)).toThrow(v.ValidationError)
  })
})

describe('winget upgrade output', () => {
  it('reads the available version from the localized table', () => {
    const out = `Name             ID         Version Verfügbar Quelle
-------------------------------------------------------
Docker Sandboxes Docker.sbx 0.56.0  0.57.1    winget
1 Aktualisierungen verfügbar.`
    expect(parseUpgrade(out)).toBe('0.57.1')
  })
  it('finds nothing when the package is up to date', () => {
    expect(parseUpgrade('Es wurde kein installiertes Paket gefunden, das den Eingabekriterien entspricht.')).toBeNull()
    expect(parseUpgrade('Docker Sandboxes Docker.sbx 0.56.0 winget')).toBeNull()
  })
  it('counts a Windows app alias that stat refuses as present', () => {
    const link = { isSymbolicLink: () => true, isFile: () => false }
    expect(present('Z:/nowhere/winget.exe', () => link)).toBe(true)
    expect(
      present('Z:/nowhere/winget.exe', () => {
        throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
      })
    ).toBe(false)
    const alias = `${process.env.LOCALAPPDATA ?? ''}\\Microsoft\\WindowsApps\\winget.exe`
    // On a Windows machine with winget this is the real alias that existsSync misses.
    let linked = false
    try {
      linked = lstatSync(alias).isSymbolicLink()
    } catch {}
    if (linked) expect(present(alias)).toBe(true)
  })
  it('tells the winget code for "no package found" apart from other failures', () => {
    expect(wingetNotFound({ ok: false, code: 2316632084 })).toBe(true) // 0x8A150014 as Node reports it
    expect(wingetNotFound({ ok: false, code: -1978335212 })).toBe(true) // the same code, signed
    expect(wingetNotFound({ ok: true, code: 0 })).toBe(true)
    expect(wingetNotFound({ ok: false, code: 1 })).toBe(false)
    expect(wingetNotFound({ ok: false, code: 0x8a15000f })).toBe(false) // source data missing
    expect(wingetNotFound({ ok: false, code: null })).toBe(false) // timeout or not started
  })
})

describe('test hooks', () => {
  it('cannot redirect sbx in a packaged app', () => {
    process.env.SBXM_TEST_HOOKS = '1'
    process.env.SBXM_SBX_PATH = 'C:\\evil\\sbx.exe'
    try {
      allowTestHooks(false)
      expect(resolveSbxPath()).not.toBe('C:\\evil\\sbx.exe')
      allowTestHooks(true)
      expect(resolveSbxPath()).toBe('C:\\evil\\sbx.exe')
    } finally {
      allowTestHooks(true)
      delete process.env.SBXM_TEST_HOOKS
      delete process.env.SBXM_SBX_PATH
    }
  })
})

describe('externalUrlAllowed', () => {
  it.each([
    ['https://docs.docker.com/ai/sandboxes/', true],
    ['http://localhost:3000/', true],
    ['http://127.0.0.1:8080/x', true],
    ['http://localhost/', false],
    ['http://example.com/', false],
    ['https://user:pw@example.com/', false],
    ['file:///C:/Windows/System32/calc.exe', false],
    ['ms-settings:privacy', false],
    ['javascript:alert(1)', false],
    ['not a url', false]
  ])('%s → %s', (url, ok) => {
    expect(externalUrlAllowed(url)).toBe(ok)
  })
})

describe('app release check helpers', async () => {
  const { githubRepo, isNewer, tagVersion } = await import('../src/shared/version')
  it.each([
    [{ type: 'git', url: 'https://github.com/D3rAmigo/sandbox-manager.git' }, 'D3rAmigo/sandbox-manager'],
    ['github:owner/repo', 'owner/repo'],
    ['git+https://github.com/o/r', 'o/r'],
    ['https://gitlab.com/o/r', null],
    ['https://github.com/o/r/../../x', null],
    [undefined, null]
  ])('githubRepo(%j) → %s', (input, out) => {
    expect(githubRepo(input)).toBe(out)
  })
  it('reads tags and compares versions', () => {
    expect(tagVersion('v1.2.0')).toBe('1.2.0')
    expect(tagVersion('1.2.0-beta.1')).toBeNull()
    expect(isNewer('1.10.0', '1.9.9')).toBe(true)
    expect(isNewer('1.2.0', '1.2.0')).toBe(false)
    expect(isNewer('1.1.9', '1.2.0')).toBe(false)
  })
})
