import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DOCS_PAGES, DOCS_SECTIONS, docsSectionFor, docsUrl } from '@shared/docs'
import { externalUrlAllowed } from '@shared/security'
import { describe, expect, it } from 'vitest'

const page = (file: string) => readFileSync(join(__dirname, '..', 'docs', file), 'utf8')

describe('online guide', () => {
  for (const [lang, file] of Object.entries(DOCS_PAGES)) {
    it(`${file} has every section the app links to`, () => {
      const html = page(file)
      for (const id of DOCS_SECTIONS) expect(html, `#${id} in ${file}`).toContain(`<section id="${id}">`)
      expect(html).toContain(`<html lang="${lang}">`)
    })

    it(`${file} only uses images that exist`, () => {
      const html = page(file)
      const imgs = [...html.matchAll(/src="([^"]+\.png)"/g)].map((m) => m[1])
      expect(imgs.length).toBeGreaterThan(5)
      for (const src of imgs) expect(() => readFileSync(join(__dirname, '..', 'docs', src)), src).not.toThrow()
    })
  }

  it('builds allowed https links per language and section', () => {
    expect(docsUrl('de', 'network')).toBe('https://d3ramigo.github.io/sandbox-manager/anleitung.html#network')
    expect(docsUrl('en')).toBe('https://d3ramigo.github.io/sandbox-manager/guide.html')
    expect(docsUrl('fr')).toContain('guide.html')
    for (const s of DOCS_SECTIONS) expect(externalUrlAllowed(docsUrl('de', s))).toBe(true)
  })

  it('maps app pages to guide sections', () => {
    expect(docsSectionFor('overview')).toBe('sandboxes')
    expect(docsSectionFor('detail', 'files')).toBe('files')
    expect(docsSectionFor('detail', 'changes')).toBe('files')
    expect(docsSectionFor('detail', 'network')).toBe('network')
    expect(docsSectionFor('detail', 'details')).toBe('sandboxes')
    expect(docsSectionFor('credentials')).toBe('access')
    expect(docsSectionFor('unknown')).toBe('start')
    for (const p of ['terminals', 'network', 'mcp', 'storage', 'activity', 'settings']) expect(docsSectionFor(p)).toBe(p)
  })
})
