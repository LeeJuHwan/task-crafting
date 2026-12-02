import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'motion/react'
import '../styles/flow.css'
import './landing.css'
import { Landing } from './Landing'
import { setLang } from '../i18n'

setLang('en')

createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <Landing />
  </MotionConfig>,
)
