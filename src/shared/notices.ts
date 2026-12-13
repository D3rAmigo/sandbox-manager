/** One third-party package from THIRD_PARTY_NOTICES.txt (written by scripts/notices.js). */
export interface NoticeEntry {
  /** name@version */
  id: string
  license: string
  /** Repository or homepage as written in the package; may be empty. */
  source: string
  /** License text; empty when the package has no license file. */
  text: string
}

/** What the license dialog shows: the app's own license and the shipped third-party packages. */
export interface Notices {
  app: string | null
  entries: NoticeEntry[]
}

const RULE = /^-{20,}\s*$/m
const HEAD = /^(\S.*?)\s{2,}\((.*)\)\s*$/

/** Splits THIRD_PARTY_NOTICES.txt into its packages. The intro before the first rule is skipped. */
export function parseNotices(text: string): NoticeEntry[] {
  const chunks = text.replace(/\r\n/g, '\n').split(RULE).slice(1)
  const entries: NoticeEntry[] = []
  for (const chunk of chunks) {
    const lines = chunk.replace(/^\n+/, '').split('\n')
    const head = HEAD.exec(lines[0] ?? '')
    if (!head) continue
    const source = (lines[1] ?? '').trim()
    const body = lines.slice(2).join('\n').trim()
    entries.push({
      id: head[1],
      license: head[2],
      source,
      text: body === '(no license file in the package)' ? '' : body
    })
  }
  return entries
}

/** Turns package repository notations (git+https://…, git://…, github:x/y) into a browser link, or null. */
export function sourceUrl(source: string): string | null {
  let s = source.trim()
  if (!s) return null
  const gh = /^github:([\w.-]+\/[\w.-]+)$/.exec(s)
  if (gh) s = `https://github.com/${gh[1]}`
  s = s
    .replace(/^git\+/, '')
    .replace(/^git:\/\//, 'https://')
    .replace(/^ssh:\/\/git@/, 'https://')
  s = s.replace(/\.git$/, '').replace(/#.*$/, '')
  return /^https:\/\/[^\s/]+\/\S*$/.test(s) ? s : null
}
