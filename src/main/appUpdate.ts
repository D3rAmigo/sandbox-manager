// Looks for a newer release of this app on GitHub. It only tells the user and links the release
// page: downloading and starting an installer stays with the user (and SmartScreen / signature
// checks), so a compromised release feed cannot install anything by itself.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AppUpdateInfo } from '@shared/types'
import { githubRepo, isNewer, tagVersion } from '@shared/version'
import { app, net } from 'electron'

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
  const fake = testHooks ? process.env.SBXM_FAKE_APP_UPDATE : undefined
  if (fake) return { state: 'available', current, latest: fake, url: `https://github.com/${r}/releases/tag/v${fake}`, checkedAt }
  try {
    const { latest, url } = await latestRelease(r)
    return isNewer(latest, current) ? { state: 'available', current, latest, url, checkedAt } : { state: 'current', current, latest, checkedAt }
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
