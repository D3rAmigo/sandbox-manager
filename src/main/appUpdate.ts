// Looks for a newer release of this app on GitHub and, only when the user clicks, installs it.
// Nothing is downloaded or installed in the background. Installing works for the Windows installer
// (NSIS) and the Linux deb; macOS needs an Apple Developer ID for that and the portable exe has no
// installer, so those only get a link to the release page.

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AppUpdateInfo, AppUpdateProgress } from '@shared/types'
import { githubRepo, isNewer, tagVersion } from '@shared/version'
import { app, net } from 'electron'
import { mt } from './i18n'

let repoCache: string | null | undefined

function repo(): string | null {
  if (repoCache !== undefined) return repoCache
  try {
    repoCache = githubRepo(JSON.parse(readFileSync(join(app.getAppPath(), 'package.json'), 'utf8')).repository)
  } catch {
    repoCache = null
  }
  return repoCache
}

export async function appUpdateCheck(testHooks: boolean): Promise<AppUpdateInfo> {
  const current = app.getVersion()
  const checkedAt = new Date().toISOString()
  const r = repo()
  if (!r) return { state: 'off', current, checkedAt }
  const canInstall = selfUpdateKind(testHooks) !== null
  const fake = testHooks ? process.env.SBXM_FAKE_APP_UPDATE : undefined
  if (fake) return { state: 'available', current, latest: fake, url: `https://github.com/${r}/releases/tag/v${fake}`, checkedAt, canInstall }
  try {
    const { latest, url } = await latestRelease(r)
    return isNewer(latest, current) ? { state: 'available', current, latest, url, checkedAt, canInstall } : { state: 'current', current, latest, checkedAt }
  } catch (err) {
    return { state: 'unknown', current, checkedAt, error: err instanceof Error ? err.message : String(err) }
  }
}

/** Latest Docker Sandboxes release (macOS and Linux; Windows asks winget). */
export async function latestSbxRelease(): Promise<string> {
  return (await latestRelease('docker/sbx-releases')).latest
}

/** Only public metadata of the latest published release; no account, cookie or token is sent. */
async function latestRelease(r: string): Promise<{ latest: string; url: string }> {
  const res = await net.fetch(`https://api.github.com/repos/${r}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Sandbox-Manager' },
    credentials: 'omit',
    signal: AbortSignal.timeout(15_000)
  })
  if (!res.ok) throw new Error(`GitHub: HTTP ${res.status}`)
  const j = (await res.json()) as { tag_name?: unknown; html_url?: unknown; draft?: unknown; prerelease?: unknown }
  const latest = tagVersion(j.tag_name)
  const url = typeof j.html_url === 'string' && j.html_url.startsWith(`https://github.com/${r}/releases/`) ? j.html_url : undefined
  if (!latest || !url || j.draft || j.prerelease) throw new Error('GitHub: unexpected answer')
  return { latest, url }
}

/**
 * How this copy can install an update itself, or null: the Windows installer (not the portable
 * exe, which electron-builder marks with PORTABLE_EXECUTABLE_DIR), or the deb package (marked
 * by resources/package-type). Development builds only with the fake update test switch.
 */
export function selfUpdateKind(testHooks: boolean, env: NodeJS.ProcessEnv = process.env): 'nsis' | 'deb' | 'fake' | null {
  if (!app.isPackaged) return testHooks && env.SBXM_FAKE_APP_UPDATE ? 'fake' : null
  if (!existsSync(join(process.resourcesPath, 'app-update.yml'))) return null
  if (process.platform === 'win32') return env.PORTABLE_EXECUTABLE_DIR ? null : 'nsis'
  if (process.platform === 'linux') {
    try {
      return readFileSync(join(process.resourcesPath, 'package-type'), 'utf8').trim() === 'deb' ? 'deb' : null
    } catch {
      return null
    }
  }
  return null
}

let installing = false

/**
 * electron-updater is CommonJS and defines autoUpdater as a getter, which a dynamic import does not
 * turn into a named export: it is only on the default export (module.exports). Without this the
 * install failed with "Cannot set properties of undefined (setting 'autoDownload')".
 */
export function updaterExports<T extends object>(mod: T | { default: T }): T {
  if (Object.getOwnPropertyDescriptor(mod, 'autoUpdater')) return mod as T
  const def = (mod as { default?: T }).default
  if (def && Object.getOwnPropertyDescriptor(def, 'autoUpdater')) return def
  throw new Error('electron-updater: autoUpdater not found')
}

/**
 * Downloads the latest release for this system with electron-updater, which checks it against the
 * SHA-512 in the release's latest.yml (and the publisher's signature once the app is signed), then
 * quits and installs it: silently on Windows (the installer keeps the install folder) and with a
 * password prompt (pkexec) on Linux. The app starts again afterwards.
 */
export async function installAppUpdate(
  testHooks: boolean,
  progress: (p: AppUpdateProgress) => void,
  beforeQuit: () => void
): Promise<{ ok: boolean; error?: string }> {
  const kind = selfUpdateKind(testHooks)
  if (!kind) return { ok: false, error: mt('update.notSupported') }
  if (installing) return { ok: false, error: mt('update.busy') }
  installing = true
  try {
    if (kind === 'fake') {
      // Test switch: shows the progress, installs nothing.
      for (const percent of [0, 20, 45, 70, 100]) {
        progress({ phase: 'download', percent })
        await new Promise((r) => setTimeout(r, 300))
      }
      return { ok: false, error: mt('update.testMode') }
    }
    const { autoUpdater } = updaterExports(await import('electron-updater'))
    autoUpdater.autoDownload = false
    autoUpdater.autoInstallOnAppQuit = false
    autoUpdater.allowPrerelease = false
    autoUpdater.allowDowngrade = false
    autoUpdater.logger = null
    progress({ phase: 'download', percent: 0 })
    const found = await autoUpdater.checkForUpdates()
    if (!found?.isUpdateAvailable) return { ok: false, error: mt('update.none') }
    const onProgress = (p: { percent: number }) => progress({ phase: 'download', percent: Math.round(p.percent) })
    autoUpdater.on('download-progress', onProgress)
    try {
      await autoUpdater.downloadUpdate()
    } finally {
      autoUpdater.off('download-progress', onProgress)
    }
    progress({ phase: 'install', percent: 100 })
    beforeQuit()
    // isSilent: no installer wizard on Windows; isForceRunAfter: start the new version.
    setImmediate(() => autoUpdater.quitAndInstall(true, true))
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  } finally {
    installing = false
  }
}
