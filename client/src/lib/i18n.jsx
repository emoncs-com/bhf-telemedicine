import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { bn } from './bn'
import { setLocale } from './format'

// English text is the key. Bangla comes from the dictionary in bn.js; anything missing falls back to English.
const KEY = 'bhf_lang'
const LangContext = createContext(null)

function initialLang() {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'bn' || saved === 'en') return saved
  } catch {
    /* storage blocked */
  }
  return navigator.language?.toLowerCase().startsWith('bn') ? 'bn' : 'en'
}

const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`)) : s)

export function LangProvider({ children }) {
  const [lang, setLang] = useState(initialLang)
  setLocale(lang)

  useEffect(() => {
    document.documentElement.lang = lang === 'bn' ? 'bn' : 'en'
    try {
      localStorage.setItem(KEY, lang)
    } catch {
      /* storage blocked */
    }
  }, [lang])

  const t = useCallback((s, vars) => fill(lang === 'bn' ? bn[s] ?? s : s, vars), [lang])
  const toggle = useCallback(() => setLang((l) => (l === 'bn' ? 'en' : 'bn')), [])
  const value = useMemo(() => ({ lang, t, toggle, setLang }), [lang, t, toggle])
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>
}

export const useT = () => useContext(LangContext)
