import { useEffect, useState, type ReactNode } from 'react'
import { isLanguage, languages, translate, type Language } from './languages'
import { LanguageContext, useLanguage } from './language-context'

const key = 'briefready:language:v1'

function loadLanguage(): Language {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '{}')
    return isLanguage(data?.ui) ? data.ui : isLanguage(data?.output) ? data.output : 'en'
  } catch {
    return 'en'
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState(loadLanguage)
  useEffect(() => {
    document.documentElement.lang = language
    try { localStorage.setItem(key, JSON.stringify({ ui: language, output: language })) } catch { /* In-memory preference remains usable. */ }
  }, [language])
  return <LanguageContext.Provider value={{
    ui: language,
    output: language,
    t: (text, vars) => translate(language, text, vars),
    setOutput: setLanguage,
  }}>{children}</LanguageContext.Provider>
}

export function LanguageSettings() {
  const { ui, setOutput } = useLanguage()
  return <details className="language-settings">
    <summary className="button secondary small">{translate(ui, 'Language')} <span lang={ui}>{languages[ui]}</span></summary>
    <div className="language-panel">
      <label className="change-field">{translate(ui, 'Language')}
        <select value={ui} onChange={(event) => {
          if (isLanguage(event.target.value)) setOutput(event.target.value)
        }}>
          {Object.entries(languages).map(([code, label]) => <option key={code} value={code} lang={code}>{label}</option>)}
        </select>
      </label>
      <p className="muted">{translate(ui, 'The interface and the analysis use this language.')}</p>
    </div>
  </details>
}
