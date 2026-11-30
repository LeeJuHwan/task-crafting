// Aceternity "Timeline"에서 가져옴: 스크롤을 따라 세로 빔이 차오르고, 날짜 제목은 붙어서 따라온다.
import { motion, useScroll, useTransform } from 'motion/react'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

export interface TimelineEntry {
  key: string
  title: ReactNode
  sub?: ReactNode
  content: ReactNode
}

export function Timeline({ data }: { data: TimelineEntry[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(0)
  useLayoutEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(() => setHeight(ref.current?.getBoundingClientRect().height ?? 0))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 30%', 'end 70%'] })
  const h = useTransform(scrollYProgress, [0, 1], [0, height])
  const o = useTransform(scrollYProgress, [0, 0.08], [0, 1])
  return (
    <div ref={ref} className="tl">
      {data.map((item) => (
        <div key={item.key} className="tl-row">
          <div className="tl-when">
            <span className="tl-dot" aria-hidden="true" />
            <div>
              <div className="tl-title">{item.title}</div>
              {item.sub && <div className="tl-sub">{item.sub}</div>}
            </div>
          </div>
          <div className="tl-body">{item.content}</div>
        </div>
      ))}
      <div className="tl-rail" style={{ height }} aria-hidden="true">
        <motion.div className="tl-beam" style={{ height: h, opacity: o }} />
      </div>
    </div>
  )
}
