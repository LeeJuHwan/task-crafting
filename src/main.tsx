import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/web.css'
import './styles/flow.css'
import { MotionConfig } from 'motion/react'
import App from './App.tsx'
import { BoardStore } from './store/boardStore'
import { createIdbRepo } from './store/idbRepo'
import { webHost } from './host'

const store = new BoardStore(createIdbRepo())
const host = webHost()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* 운영체제의 동작 줄이기 설정을 따른다 */}
    <MotionConfig reducedMotion="user">
      <App store={store} host={host} />
    </MotionConfig>
  </StrictMode>,
)

// 빌드한 앱에서만 오프라인 지원을 켠다. 개발 중에는 캐시가 방해가 된다
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}
