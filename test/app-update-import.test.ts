import { execFileSync } from 'node:child_process'
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: {}, net: {} }))
vi.mock('../src/main/i18n', () => ({ mt: (k: string) => k }))

describe('updaterExports', () => {
  it('handles electron-updater as Node imports it in the built app', async () => {
    const { updaterExports } = await import('../src/main/appUpdate')
    // A separate Node process: Vitest's own import() would add the named export itself.
    const script = `import('electron-updater').then((m) => process.stdout.write(JSON.stringify({
      named: !!Object.getOwnPropertyDescriptor(m, 'autoUpdater'),
      def: !!(m.default && Object.getOwnPropertyDescriptor(m.default, 'autoUpdater'))
    })))`
    const shape = JSON.parse(execFileSync(process.execPath, ['-e', script], { cwd: __dirname, encoding: 'utf8' }))
    // This is what broke the install in 1.4.0 and 1.5.0: no named autoUpdater.
    expect(shape).toEqual({ named: false, def: true })
    const inner = { autoUpdater: 'updater' }
    expect(updaterExports({ default: inner }).autoUpdater).toBe('updater')
  })

  it('takes named exports when they are there and fails clearly otherwise', async () => {
    const { updaterExports } = await import('../src/main/appUpdate')
    const named = { autoUpdater: 1 }
    expect(updaterExports(named)).toBe(named)
    expect(() => updaterExports({ default: {} })).toThrow(/autoUpdater/)
  })
})
