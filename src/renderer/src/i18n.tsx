import { type Lang, localeOf, type MessageKey, type Params, resolveLang, translate } from '@shared/i18n'
import { createContext, Fragment, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react'

export type LangSetting = 'system' | Lang

/** Language currently shown; read by helpers outside React (toasts, date formatting). */
let current: Lang = resolveLang(navigator.language)

export function currentLang(): Lang {
  return current
}

/** Translate outside of components. Components use useI18n() so they re-render on a language switch. */
export function t(key: MessageKey, params?: Params): string {
  return translate(current, key, params)
}

interface I18n {
  lang: Lang
  setting: LangSetting
  systemLang: Lang
  setSetting: (s: LangSetting) => void
  t: (key: MessageKey, params?: Params) => string
}

const Ctx = createContext<I18n | null>(null)

export function useI18n(): I18n {
  return useContext(Ctx)!
}

function readSetting(): LangSetting {
  const v = localStorage.getItem('lang')
  return v === 'de' || v === 'en' ? v : 'system'
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [setting, setSettingState] = useState<LangSetting>(readSetting)
  const systemLang = resolveLang(navigator.language)
  const lang: Lang = setting === 'system' ? systemLang : setting
  current = lang

  const setSetting = useCallback((s: LangSetting) => {
    if (s === 'system') localStorage.removeItem('lang')
    else localStorage.setItem('lang', s)
    setSettingState(s)
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang
    window.sbxm.setLanguage(lang)
  }, [lang])

  const value = useMemo<I18n>(() => ({ lang, setting, systemLang, setSetting, t: (k, p) => translate(lang, k, p) }), [lang, setting, systemLang, setSetting])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/** Renders translated text with **bold** and `code` markup (no HTML is ever interpreted). */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('**') && p.endsWith('**') && p.length > 4 ? (
          <b key={i}>{p.slice(2, -2)}</b>
        ) : p.startsWith('`') && p.endsWith('`') && p.length > 2 ? (
          <code key={i}>{p.slice(1, -1)}</code>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        )
      )}
    </>
  )
}

export function dateLocale(): string {
  return localeOf(current)
}
