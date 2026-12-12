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

/** The system the app runs on. Texts about installing, paths and the window differ per system. */
export type Host = 'win' | 'mac' | 'linux'

export function hostOf(platform: string): Host {
  return platform === 'win32' ? 'win' : platform === 'darwin' ? 'mac' : 'linux'
}

let host: Host = 'win'
/** Set once at start (main process and renderer): picks the "key@mac" or "key@linux" variant of a text. */
export function setHost(h: Host): void {
  host = h
}

export function translate(lang: Lang, key: MessageKey, params?: Params): string {
  const variant = host === 'win' ? undefined : (`${key}@${host}` as MessageKey)
  const dict = dictionaries[lang]
  const text = (variant && (dict[variant] ?? dictionaries.en[variant])) || (dict[key] ?? dictionaries.en[key] ?? key)
  if (!params) return text
  return text.replace(/\{(\w+)\}/g, (m, p: string) => (p in params ? String(params[p]) : m))
}
