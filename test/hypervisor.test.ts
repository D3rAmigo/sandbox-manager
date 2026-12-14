import { describe, expect, it } from 'vitest'
import { ELEVATED_SCRIPT, enableHypervisorArgs, parseHypervisor } from '../src/main/hypervisor'
import { PtyManager } from '../src/main/pty'

describe('parseHypervisor', () => {
  it('ok when a hypervisor runs, whatever the firmware flag says', () => {
    expect(parseHypervisor('{"hypervisor":true,"firmware":false}')).toBe('ok')
    expect(parseHypervisor('{"hypervisor":true,"firmware":true}')).toBe('ok')
  })
  it('off when none runs but the firmware allows it; bios when the firmware has it off', () => {
    expect(parseHypervisor('{"hypervisor":false,"firmware":true}')).toBe('off')
    expect(parseHypervisor('{"hypervisor":false,"firmware":false}')).toBe('bios')
  })
  it('takes the last line and says unknown for anything else', () => {
    expect(parseHypervisor('warning\r\n{"hypervisor":true,"firmware":true}\r\n')).toBe('ok')
    expect(parseHypervisor('')).toBe('unknown')
    expect(parseHypervisor('not json')).toBe('unknown')
    expect(parseHypervisor('{"hypervisor":"yes"}')).toBe('unknown')
  })
})

describe('enableHypervisorArgs', () => {
  const args = enableHypervisorArgs("it's fine")
  const script = args[args.length - 1]
  it('asks for elevation and hands the elevated part over encoded, so no quoting can break it', () => {
    expect(args.slice(0, 3)).toEqual(['-NoProfile', '-NoLogo', '-Command'])
    expect(script).toContain('Start-Process -FilePath powershell.exe -Verb RunAs -Wait')
    const encoded = /'-EncodedCommand','([A-Za-z0-9+/=]+)'/.exec(script)?.[1] ?? ''
    expect(Buffer.from(encoded, 'base64').toString('utf16le')).toBe(ELEVATED_SCRIPT)
  })
  it('runs only the documented feature and the boot setting', () => {
    expect(ELEVATED_SCRIPT).toContain('Enable-WindowsOptionalFeature -Online -FeatureName HypervisorPlatform -All -NoRestart')
    expect(ELEVATED_SCRIPT).toContain('bcdedit /set hypervisorlaunchtype auto')
    expect(ELEVATED_SCRIPT).not.toMatch(/Remove-|Disable-|format|del /i)
  })
  it('escapes a quote in the intro text', () => {
    expect(script).toContain("Write-Host 'it''s fine'")
  })
})

describe('enable-hypervisor terminal', () => {
  const req = { kind: 'enable-hypervisor', sandbox: '', cols: 80, rows: 24 } as Parameters<typeof PtyManager.argsFor>[0]
  it.runIf(process.platform === 'win32')('is a global powershell tab on Windows', () => {
    expect(PtyManager.argsFor(req)).toMatchObject({ file: 'powershell.exe', global: true })
  })
  it.skipIf(process.platform === 'win32')('is refused on other systems', () => {
    expect(() => PtyManager.argsFor(req)).toThrow()
  })
})
