import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@xterm/xterm/css/xterm.css'
import './index.css'
import { hostOf, setHost } from '@shared/i18n'
import App from './App'

// Texts and the title bar differ per system (see translate); set before the first render.
const host = hostOf(window.sbxm.platform)
setHost(host)
document.documentElement.dataset.host = host

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
