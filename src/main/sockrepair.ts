// Repair for a sbx start failure seen on recent Windows builds: when sandboxd ends, the AF_UNIX
// socket file containerd/containerd.sock.ttrpc stays behind and Windows refuses every access to
// it (error 1920), even reading or renaming it. sandboxd removes that file on start, fails, and
// never comes up again.
//
// The file is empty and only a rendezvous point, but it cannot be moved. Its folder can: the
// repair renames the containerd folder, creates a fresh one and moves every other entry (root
// with the sandbox images, state) back by rename. Nothing is copied or deleted, and any failure
// undoes the steps done so far. The old folder, now holding only the dead socket, is parked in
// containerd-stale-sockets.

import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, rename, rmdir } from 'node:fs/promises'
import { join } from 'node:path'

export const SOCKET = 'containerd.sock.ttrpc'
const PARKED = 'containerd-stale-sockets'

/** sandboxd's state folder on Windows; null elsewhere. */
export function sandboxdDir(env: NodeJS.ProcessEnv = process.env, testHooks = false): string | null {
  if (testHooks && env.SBXM_SBX_STATE_DIR) return env.SBXM_SBX_STATE_DIR
  if (process.platform !== 'win32' || !env.LOCALAPPDATA) return null
  return join(env.LOCALAPPDATA, 'DockerSandboxes', 'sandboxes', 'state', 'sandboxd')
}

/** True when the newest start attempt in sandboxd's stderr log failed on removing the socket file. */
export function lastStartFailedOnSocket(log: string): boolean {
  const starts = log.split(/^=== .*starting sandboxd.*===\s*$/m)
  const last = starts[starts.length - 1] ?? ''
  return /failed to get listener for main ttrpc endpoint: remove .*containerd\.sock\.ttrpc/i.test(last)
}

/** Whether sbx is stuck on the dead socket file: it is there and the last daemon start failed on it. */
export async function stuckSocket(dir: string | null): Promise<boolean> {
  if (!dir) return false
  try {
    // readdir, not stat: stat on the dead file fails just like every other access.
    if (!(await readdir(join(dir, 'containerd'))).includes(SOCKET)) return false
    const log = await readFile(join(dir, 'daemon-stderr.log'), 'utf8')
    return lastStartFailedOnSocket(log.slice(-20000))
  } catch {
    return false
  }
}

/**
 * Moves the dead socket out of sandboxd's way. The caller makes sure the daemon is not running.
 * Returns the folder the dead socket was parked in.
 */
export async function repairSocket(dir: string, stamp = new Date().toISOString().replace(/[:.]/g, '-')): Promise<string> {
  const live = join(dir, 'containerd')
  const old = join(dir, `containerd.repair-${stamp}`)
  if (existsSync(old)) throw new Error(`${old} exists`)
  const entries = (await readdir(live)).filter((e) => e !== SOCKET)

  await rename(live, old)
  const moved: string[] = []
  try {
    await mkdir(live)
    for (const e of entries) {
      await rename(join(old, e), join(live, e))
      moved.push(e)
    }
  } catch (err) {
    // Put everything back the way it was.
    for (const e of moved.reverse()) await rename(join(live, e), join(old, e)).catch(() => {})
    await rmdir(live).catch(() => {})
    await rename(old, live).catch(() => {})
    throw err
  }

  // Tidy up: keep the dead sockets together in one folder. Not being able to is harmless.
  const parked = join(dir, PARKED, stamp)
  try {
    await mkdir(join(dir, PARKED), { recursive: true })
    await rename(old, parked)
    return parked
  } catch {
    return old
  }
}
