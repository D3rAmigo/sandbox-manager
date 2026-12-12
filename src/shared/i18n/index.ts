// Minimal translation layer shared by the main process and the renderer (no dependencies).

import { de } from './de'
import { en } from './en'

export type Lang = 'de' | 'en'
export type MessageKey = keyof typeof de
export type Params = Record<string, string | number>

export const LANGS: Lang[] = ['de', 'en']
export const dictionaries: Record<Lang, Record<MessageKey, string>> = { de, en }

/** German for German locales, English for everything else. */
export function resolveLang(locale: string | undefined | null): Lang {
  return locale?.toLowerCase().startsWith('de') ? 'de' : 'en'
}

/** BCP 47 tag for date and number formatting. */
export function localeOf(lang: Lang): string {
  return lang === 'de' ? 'de-DE' : 'en-US'
}

export function translate(lang: Lang, key: MessageKey, params?: Params): string {
  const text = dictionaries[lang][key] ?? dictionaries.en[key] ?? key
  if (!params) return text
  return text.replace(/\{(\w+)\}/g, (m, p: string) => (p in params ? String(params[p]) : m))
}
