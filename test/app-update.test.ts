// Which copies of the app may install an update themselves. Runs on every system in CI; each
// system checks its own branch (Windows installer vs portable, Linux deb, macOS never).
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'

const electron = vi.hoisted(() => ({ app: { isPackaged: false, getVersion: () => '1.0.0', getAppPath: () => '.' }, net: {} }))
vi.mock('electron', () => electron)
const { selfUpdateKind } = await import('../src/main/appUpdate')

const resources = mkdtempSync(join(tmpdir(), 'sbxm-res-'))
afterAll(() => rmSync(resources, { recursive: true, force: true }))

describe('selfUpdateKind', () => {
  it('development builds: only with the fake update test switch', () => {
    electron.app.isPackaged = false
    expect(selfUpdateKind(false, { SBXM_FAKE_APP_UPDATE: '9.9.9' })).toBeNull()
    expect(selfUpdateKind(true, {})).toBeNull()
    expect(selfUpdateKind(true, { SBXM_FAKE_APP_UPDATE: '9.9.9' })).toBe('fake')
  })

  it('installed copies: by system and package', () => {
    electron.app.isPackaged = true
    const proc = process as NodeJS.Process & { resourcesPath: string }
    const before = proc.resourcesPath
    proc.resourcesPath = resources
    try {
      // No app-update.yml (built without a release feed): never.
      expect(selfUpdateKind(false, {})).toBeNull()
      writeFileSync(join(resources, 'app-update.yml'), 'provider: github\n')
      // The fake switch never applies to an installed copy.
      expect(selfUpdateKind(true, { SBXM_FAKE_APP_UPDATE: '9.9.9' })).toBe(process.platform === 'win32' ? 'nsis' : null)
      if (process.platform === 'win32') {
        expect(selfUpdateKind(false, {})).toBe('nsis')
        expect(selfUpdateKind(false, { PORTABLE_EXECUTABLE_DIR: 'C:\\x' })).toBeNull()
      } else if (process.platform === 'linux') {
        expect(selfUpdateKind(false, {})).toBeNull()
        writeFileSync(join(resources, 'package-type'), 'deb\n')
        expect(selfUpdateKind(false, {})).toBe('deb')
        writeFileSync(join(resources, 'package-type'), 'rpm\n')
        expect(selfUpdateKind(false, {})).toBeNull()
      } else {
        expect(selfUpdateKind(false, {})).toBeNull()
      }
    } finally {
      proc.resourcesPath = before
      electron.app.isPackaged = false
    }
  })
})
