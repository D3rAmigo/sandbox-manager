import { describe, expect, it } from 'vitest'
import { resolveLang, translate } from '../src/shared/i18n'
import { de } from '../src/shared/i18n/de'
import { en } from '../src/shared/i18n/en'

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
const markup = (s: string) => (s.match(/\*\*|`/g) ?? []).length

describe('dictionaries', () => {
  it('have the same keys', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(de).sort())
  })

  it('only have @mac / @linux variants of keys that also exist without the suffix', () => {
    for (const [lang, dict] of Object.entries({ de, en })) {
      for (const key of Object.keys(dict).filter((k) => /@(mac|linux)$/.test(k))) {
        expect(Object.keys(dict), `${lang}:${key}`).toContain(key.replace(/@(mac|linux)$/, ''))
      }
    }
  })

  it('use the same placeholders in every message', () => {
    for (const key of Object.keys(de) as (keyof typeof de)[]) {
      expect(placeholders(en[key]), key).toEqual(placeholders(de[key]))
    }
  })

  it('have no empty messages and balanced **bold** / `code` markup', () => {
    for (const [lang, dict] of Object.entries({ de, en })) {
      for (const [key, text] of Object.entries(dict)) {
        expect(text.trim(), `${lang}:${key}`).not.toBe('')
        expect(markup(text) % 2, `${lang}:${key}`).toBe(0)
      }
    }
  })
})

describe('translate', () => {
  it('fills placeholders', () => {
    expect(translate('en', 'sb.stopped', { name: 'demo' })).toContain('demo')
    expect(translate('de', 'sb.stopped', { name: 'demo' })).toContain('demo')
  })

  it('leaves unknown placeholders visible', () => {
    expect(translate('en', 'sb.stopped')).toContain('{name}')
  })
})

describe('resolveLang', () => {
  it.each([
    ['de', 'de'],
    ['de-DE', 'de'],
    ['de-AT', 'de'],
    ['en-US', 'en'],
    ['fr-FR', 'en'],
    ['', 'en']
  ])('%s -> %s', (locale, lang) => {
    expect(resolveLang(locale)).toBe(lang)
  })
})
