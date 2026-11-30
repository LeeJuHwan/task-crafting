// Obsidian 플러그인 화면을 브라우저에서 미리 보는 입구. Obsidian 버튼·입력칸 기본 스타일을 흉내 낸 틀 안에 띄운다.
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'motion/react'
import './styles/flow.css'
import App from './App.tsx'
import { BoardStore } from './store/boardStore'
import { createIdbRepo } from './store/idbRepo'
import type { Host } from './host'

const store = new BoardStore(createIdbRepo())
const host: Host = { kind: 'obsidian', useHash: false, events: new EventTarget(), openCardNote: async (c) => alert(`노트 열기: ${c.title}`) }
createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <App store={store} host={host} />
  </MotionConfig>,
)
