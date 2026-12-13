// The online guide on the project website, one page per language with the same section ids.
// test/docs.test.ts checks that every section id exists in both pages under docs/.

export const SITE_URL = 'https://d3ramigo.github.io/sandbox-manager/'

export const DOCS_PAGES = { de: 'de/anleitung.html', en: 'guide.html' } as const

export const DOCS_SECTIONS = [
  'start',
  'install',
  'setup',
  'create',
  'sandboxes',
  'terminals',
  'desktop',
  'files',
  'network',
  'access',
  'mcp',
  'storage',
  'activity',
  'search',
  'settings',
  'updates',
  'troubleshooting',
  'uninstall'
] as const

export type DocsSection = (typeof DOCS_SECTIONS)[number]

/** Which part of the guide belongs to an app page (and, on the detail page, to a tab). */
export function docsSectionFor(page: string, tab?: string): DocsSection {
  switch (page) {
    case 'detail':
      if (tab === 'files' || tab === 'changes') return 'files'
      if (tab === 'network') return 'network'
      return 'sandboxes'
    case 'overview':
      return 'sandboxes'
    case 'terminals':
      return 'terminals'
    case 'network':
      return 'network'
    case 'credentials':
      return 'access'
    case 'mcp':
      return 'mcp'
    case 'storage':
      return 'storage'
    case 'activity':
      return 'activity'
    case 'settings':
      return 'settings'
    default:
      return 'start'
  }
}

/** URL of the guide in the given language, optionally at a section. */
/** The public project page, for release notes and bug reports. */
export const REPO_URL = 'https://github.com/D3rAmigo/sandbox-manager'

export function docsUrl(lang: string, section?: DocsSection): string {
  const page = lang === 'de' ? DOCS_PAGES.de : DOCS_PAGES.en
  return `${SITE_URL}${page}${section ? `#${section}` : ''}`
}
