import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { lastStartFailedOnSocket, repairSocket, SOCKET, sandboxdDir, stuckSocket } from '../src/main/sockrepair'

// rename can be made to fail once, to check that a failed repair puts everything back.
let failRenameOn: string | null = null
vi.mock('node:fs/promises', async (orig) => {
  const real = await orig<typeof import('node:fs/promises')>()
  return {
    ...real,
    rename: async (a: string, b: string) => {
      if (failRenameOn && a.endsWith(failRenameOn)) {
        failRenameOn = null
        throw new Error('simulated rename failure')
      }
      return real.rename(a, b)
    }
  }
})

const FAIL = `error: failed to start backend in-process: start backend: starting server: failed to get listener for main ttrpc endpoint: remove C:\\Users\\x\\AppData\\Local\\DockerSandboxes\\sandboxes\\state\\sandboxd\\containerd\\${SOCKET}: Das System kann auf die Datei nicht zugreifen.`
const start = (t: string) => `=== sbx v0.56.0 starting sandboxd at ${t} ===`

const dirs: string[] = []
function fakeState(log: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'sbxm-sock-'))
  dirs.push(dir)
  mkdirSync(join(dir, 'containerd', 'root', 'io.containerd.content.v1.content'), { recursive: true })
  writeFileSync(join(dir, 'containerd', 'root', 'io.containerd.content.v1.content', 'blob'), 'data')
  mkdirSync(join(dir, 'containerd', 'state'))
  writeFileSync(join(dir, 'containerd', SOCKET), '')
  writeFileSync(join(dir, 'daemon-stderr.log'), log)
  return dir
}
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
  failRenameOn = null
})

describe('lastStartFailedOnSocket', () => {
  it('sees the failure in the newest start', () => {
    expect(lastStartFailedOnSocket(`${start('a')}\n${FAIL}\n${start('b')}\n${FAIL}\n`)).toBe(true)
  })
  it('ignores an old failure when the last start went fine', () => {
    expect(lastStartFailedOnSocket(`${start('a')}\n${FAIL}\n${start('b')}\n`)).toBe(false)
  })
  it('ignores other errors', () => {
    expect(lastStartFailedOnSocket(`${start('a')}\nerror: something else\n`)).toBe(false)
  })
  it('handles an empty log', () => expect(lastStartFailedOnSocket('')).toBe(false))
})

describe('sandboxdDir', () => {
  it('uses the test folder only with test hooks', () => {
    expect(sandboxdDir({ SBXM_SBX_STATE_DIR: '/t' }, true)).toBe('/t')
    expect(sandboxdDir({ SBXM_SBX_STATE_DIR: '/t' }, false)).not.toBe('/t')
  })
})

describe('stuckSocket', () => {
  it('is true with the socket file and a failed last start', async () => {
    expect(await stuckSocket(fakeState(`${start('a')}\n${FAIL}\n`))).toBe(true)
  })
  it('is false when the last start worked', async () => {
    expect(await stuckSocket(fakeState(`${start('a')}\n${FAIL}\n${start('b')}\n`))).toBe(false)
  })
  it('is false without the socket file', async () => {
    const dir = fakeState(`${start('a')}\n${FAIL}\n`)
    rmSync(join(dir, 'containerd', SOCKET))
    expect(await stuckSocket(dir)).toBe(false)
  })
  it('is false for a missing folder or none', async () => {
    expect(await stuckSocket(join(tmpdir(), 'does-not-exist-sbxm'))).toBe(false)
    expect(await stuckSocket(null)).toBe(false)
  })
})

describe('repairSocket', () => {
  it('moves everything but the socket into a fresh folder and parks the socket', async () => {
    const dir = fakeState(`${start('a')}\n${FAIL}\n`)
    const parked = await repairSocket(dir, 'stamp1')
    expect(readdirSync(join(dir, 'containerd')).sort()).toEqual(['root', 'state'])
    expect(readFileSync(join(dir, 'containerd', 'root', 'io.containerd.content.v1.content', 'blob'), 'utf8')).toBe('data')
    expect(parked).toBe(join(dir, 'containerd-stale-sockets', 'stamp1'))
    expect(readdirSync(parked)).toEqual([SOCKET])
    expect(readdirSync(dir).filter((e) => e.startsWith('containerd.repair-'))).toEqual([])
  })
  it('can run again after the next failure', async () => {
    const dir = fakeState('')
    await repairSocket(dir, 's1')
    writeFileSync(join(dir, 'containerd', SOCKET), '')
    await repairSocket(dir, 's2')
    expect(readdirSync(join(dir, 'containerd-stale-sockets')).sort()).toEqual(['s1', 's2'])
    expect(readdirSync(join(dir, 'containerd')).sort()).toEqual(['root', 'state'])
  })
  it('puts everything back when a step fails', async () => {
    const dir = fakeState('')
    failRenameOn = join('containerd.repair-s3', 'state')
    await expect(repairSocket(dir, 's3')).rejects.toThrow('simulated')
    expect(readdirSync(join(dir, 'containerd')).sort()).toEqual(['root', SOCKET, 'state'].sort())
    expect(readFileSync(join(dir, 'containerd', 'root', 'io.containerd.content.v1.content', 'blob'), 'utf8')).toBe('data')
    expect(readdirSync(dir).filter((e) => e.startsWith('containerd.'))).toEqual([])
  })
})
