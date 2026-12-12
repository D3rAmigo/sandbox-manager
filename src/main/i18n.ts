// Language of messages created in the main process (errors, terminal titles).
// Kept free of Electron imports so the service layer can be unit-tested in plain Node.

import { type Lang, type MessageKey, type Params, translate } from '@shared/i18n'

let current: Lang = 'en'

export function setMainLang(lang: Lang): void {
  current = lang
}

export function mainLang(): Lang {
  return current
}

export function mt(key: MessageKey, params?: Params): string {
  return translate(current, key, params)
}
