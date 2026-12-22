import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { dropOldRepos } from './github/cache.ts'
import { CrashGuard, NoWebGl } from './ui/CrashScreen.tsx'
import { hasWebGl } from './webgl.ts'

dropOldRepos()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashGuard>{hasWebGl() ? <App /> : <NoWebGl />}</CrashGuard>
  </StrictMode>,
)
