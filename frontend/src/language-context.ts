import { createContext, useContext } from 'react'
import type { Language } from './languages'

export const LanguageContext = createContext({
  ui: 'en' as Language,
  output: 'en' as Language,
  t: (text: string, _vars?: Record<string, string | number>) => text,
  setOutput: (_language: Language) => {},
})

export const useLanguage = () => useContext(LanguageContext)
