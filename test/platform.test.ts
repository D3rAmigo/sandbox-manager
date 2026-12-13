// What differs between Windows, macOS and Linux. Every case runs on every system: the
// functions take the system as an argument or read it from the path's shape.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { hostOf, setHost, translate } from '../src/shared/i18n'
import { workspaceRisk } from '../src/shared/security'

vi.mock('@lydell/node-pty', () => ({ spawn: vi.fn() }))
vi.mock('electron', () => ({ app: { isPackaged: true, commandLine: { hasSwitch: () => false } } }))
const { installCommand } = await import('../src/main/pty')
const { sbxCandidates } = await import('../src/main/sbx')
const { hostPathShape } = await import('../src/main/validate')

describe('workspaceRisk on macOS and Linux', () => {
  it.each([
    ['/', '/Users/alex', 'root'],
    ['/Users', '/Users/alex', 'home'],
    ['/Users/alex', '/Users/alex', 'home'],
    ['/Users/alex/', '/Users/alex', 'home'],
    ['/home/alex', '/home/alex', 'home'],
    ['/etc', '/home/alex', 'system'],
    ['/usr/local/lib', '/home/alex', 'system'],
    ['/System/Library', '/Users/alex', 'system'],
    ['/Applications/Docker.app', '/Users/alex', 'system'],
    ['/Users/alex/.ssh', '/Users/alex', 'secrets'],
    ['/Users/alex/Library/Keychains', '/Users/alex', 'secrets'],
    ['/home/alex/.config/gh', '/home/alex', 'secrets'],
    ['/home/alex/.local/share/keyrings', '/home/alex', 'secrets'],
    ['/home/alex/.ssh:/home/agent/.ssh:ro', '/home/alex', 'secrets'],
    ['/home/alex/projects/app', '/home/alex', null],
    ['/home/alex/projects/app:/work:ro', '/home/alex', null],
    ['/home/alexander/work', '/home/alex', null],
    ['/Volumes/External/repo', '/Users/alex', null],
    ['/media/alex/usb/repo', '/home/alex', null]
  ])('%s (home %s) → %s', (path, home, risk) => {
    expect(workspaceRisk(path, home)).toBe(risk)
  })
})

describe('hostPathShape', () => {
  it.each([
    ['C:\\work', 'win32', 'ok'],
    ['/work', 'win32', 'relative'],
    ['\\\\server\\share', 'win32', 'unc'],
    ['/home/alex/work', 'linux', 'ok'],
    ['/Users/alex/work', 'darwin', 'ok'],
    ['C:\\work', 'darwin', 'relative'],
    ['work', 'linux', 'relative'],
    ['//server/share', 'linux', 'unc']
  ])('%s on %s → %s', (path, platform, shape) => {
    expect(hostPathShape(path, platform)).toBe(shape)
  })
})

describe('installCommand', () => {
  it('uses winget on Windows', () => {
    expect(installCommand('install', 'win', 'C:\\winget.exe', null)).toEqual({
      file: 'C:\\winget.exe',
      args: ['install', '--id', 'Docker.sbx', '--exact', '--source', 'winget']
    })
    expect(installCommand('update', 'win', 'C:\\winget.exe', null)?.args[0]).toBe('upgrade')
    expect(installCommand('install', 'win', null, null)).toBeNull()
  })

  it('uses Docker’s Homebrew tap on macOS', () => {
    expect(installCommand('install', 'mac', '/opt/homebrew/bin/brew', null)).toEqual({
      file: '/bin/sh',
      args: ['-c', "'/opt/homebrew/bin/brew' trust docker/tap && '/opt/homebrew/bin/brew' install docker/tap/sbx"]
    })
    expect(installCommand('update', 'mac', '/opt/homebrew/bin/brew', 'brew')?.args[1]).toBe("'/opt/homebrew/bin/brew' upgrade docker/tap/sbx")
    // Not installed with Homebrew: the app does not touch it.
    expect(installCommand('update', 'mac', '/opt/homebrew/bin/brew', null)).toBeNull()
    expect(installCommand('install', 'mac', null, null)).toBeNull()
  })

  it('quotes the Homebrew path', () => {
    expect(installCommand('update', 'mac', "/x/it's/brew", 'brew')?.args[1]).toBe("'/x/it'\\''s/brew' upgrade docker/tap/sbx")
  })

  it('only updates the docker-sbx package on Linux', () => {
    expect(installCommand('update', 'linux', null, 'apt')).toEqual({
      file: '/bin/sh',
      args: ['-c', 'sudo apt-get update && sudo apt-get install --only-upgrade docker-sbx']
    })
    expect(installCommand('update', 'linux', null, null)).toBeNull()
    expect(installCommand('install', 'linux', null, null)).toBeNull()
  })
})

describe('sbx locations', () => {
  it('knows where Docker’s installs put sbx', () => {
    expect(sbxCandidates('win')[0]).toMatch(/DockerSandboxes[\\/]bin[\\/]sbx\.exe$/)
    expect(sbxCandidates('mac')).toEqual(['/opt/homebrew/bin/sbx', '/usr/local/bin/sbx'])
    expect(sbxCandidates('linux')).toEqual(['/usr/bin/sbx', '/usr/local/bin/sbx'])
  })
})

describe('texts per system', () => {
  afterEach(() => setHost('win'))

  it('maps platforms', () => {
    expect([hostOf('win32'), hostOf('darwin'), hostOf('linux'), hostOf('freebsd')]).toEqual(['win', 'mac', 'linux', 'linux'])
  })

  it('picks the system’s variant and falls back to the plain text', () => {
    expect(translate('de', 'settings.langSystem', { lang: 'Deutsch' })).toBe('Wie Windows (Deutsch)')
    setHost('mac')
    expect(translate('de', 'settings.langSystem', { lang: 'Deutsch' })).toBe('Wie macOS (Deutsch)')
    expect(translate('en', 'setup.installHint')).toContain('Homebrew')
    expect(translate('de', 'v.notAbsolute', { path: 'x' })).toBe('Kein absoluter Pfad: x')
    setHost('linux')
    expect(translate('en', 'linux.other.text')).toContain('ubuntu2604')
  })
})
