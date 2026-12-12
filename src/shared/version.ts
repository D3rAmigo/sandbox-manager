// Pure helpers for the app's own update check (kept here so they can be tested without Electron).

/** "owner/repo" from package.json's repository field, or null when it does not name a GitHub repository. */
export function githubRepo(repository: unknown): string | null {
  const raw = typeof repository === 'string' ? repository : (repository as { url?: unknown } | null)?.url
  if (typeof raw !== 'string') return null
  const m = /^(?:github:|(?:git\+)?https:\/\/github\.com\/)([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?\/?$/.exec(raw.trim())
  return m ? `${m[1]}/${m[2]}` : null
}

/** Version from a release tag such as v1.2.0, or null. */
export function tagVersion(tag: unknown): string | null {
  const m = typeof tag === 'string' ? /^v?(\d+\.\d+\.\d+)$/.exec(tag.trim()) : null
  return m ? m[1] : null
}

/** True when version a is newer than b (both MAJOR.MINOR.PATCH). */
export function isNewer(a: string, b: string): boolean {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0)
  }
  return false
}
