import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

const COLORS = ['#f7da4d', '#f78cbb', '#8fd3ff', '#b6e36b', '#ffb05a', '#ffffff']

/**
 * Aceternity Sparkles를 '끝냈다'는 순간에 맞게 줄인 것.
 * window에 'flow:sparkle' 이벤트({x, y})가 오면 그 자리에서 작은 조각이 한 번 터진다.
 */
export function SparkleBurst() {
  const [bursts, setBursts] = useState<{ id: number; x: number; y: number }[]>([])
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const on = (e: Event) => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const d = (e as CustomEvent<{ x: number; y: number }>).detail
      // 화면 좌표를 이 층의 좌표로 바꾼다. Obsidian 안에서는 흐름 화면이 창의 일부라서다
      const box = ref.current?.getBoundingClientRect()
      const x = d.x - (box?.left ?? 0)
      const y = d.y - (box?.top ?? 0)
      const id = Date.now() + Math.random()
      setBursts((b) => [...b, { id, x, y }])
      window.setTimeout(() => setBursts((b) => b.filter((z) => z.id !== id)), 1000)
    }
    window.addEventListener('flow:sparkle', on)
    return () => window.removeEventListener('flow:sparkle', on)
  }, [])
  return (
    <div className="sparkles" aria-hidden="true" ref={ref}>
      <AnimatePresence>
        {bursts.map((b) =>
          Array.from({ length: 16 }).map((_, i) => {
            const a = (i / 16) * Math.PI * 2 + (i % 2) * 0.2
            const d = 46 + (i % 4) * 16
            const star = i % 3 === 0
            return (
              <motion.i
                key={b.id + '-' + i}
                className={star ? 'spk star' : 'spk'}
                style={{ left: b.x, top: b.y, background: star ? undefined : COLORS[i % COLORS.length], color: COLORS[i % COLORS.length] }}
                initial={{ x: 0, y: 0, scale: 0.4, opacity: 1, rotate: 0 }}
                animate={{ x: Math.cos(a) * d, y: Math.sin(a) * d + 18, scale: [0.4, 1.1, 0.6], opacity: [1, 1, 0], rotate: (i % 2 ? 1 : -1) * 120 }}
                transition={{ duration: 0.85, ease: [0.2, 0.7, 0.3, 1] }}
              />
            )
          }),
        )}
      </AnimatePresence>
    </div>
  )
}
