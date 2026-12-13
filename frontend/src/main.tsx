import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './product-refinement.css'
import App from './App.tsx'
import { LanguageProvider } from './language-settings'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider><App /></LanguageProvider>
  </StrictMode>,
)
