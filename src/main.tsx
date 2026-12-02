import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/web.css'
import './styles/flow.css'
import { MotionConfig } from 'motion/react'
import App from './App.tsx'
import { BoardStore } from './store/boardStore'
import { createIdbRepo } from './store/idbRepo'
import { webHost } from './host'
import { detectLang, setLang } from './i18n'

setLang(detectLang(new URLSearchParams(location.search).get('lang') ?? navigator.language))

const store = new BoardStore(createIdbRepo())
const host = webHost()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {}
    <MotionConfig reducedMotion="user">
      <App store={store} host={host} />
    </MotionConfig>
  </StrictMode>,
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}
