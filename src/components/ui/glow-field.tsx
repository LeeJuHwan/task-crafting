import { motion, useMotionTemplate, useMotionValue } from 'motion/react'
import { useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Aceternity Signup Form의 Input에서 가져온 테두리 빛.
 * 마우스를 따라 테두리에 은은한 빛이 번진다. 안에 input, select, textarea 무엇이든 넣는다.
 */
export function GlowField({ children, className, color = 'var(--f-accent)' }: { children: ReactNode; className?: string; color?: string }) {
  const radius = 110
  const [visible, setVisible] = useState(false)
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const r = useMotionValue(0)
  const bg = useMotionTemplate`radial-gradient(${r}px circle at ${x}px ${y}px, ${color}, transparent 80%)`
  return (
    <motion.div
      className={cn('glow-field', className)}
      style={{ background: bg }}
      onMouseMove={(e) => {
        const b = e.currentTarget.getBoundingClientRect()
        x.set(e.clientX - b.left)
        y.set(e.clientY - b.top)
      }}
      onMouseEnter={() => {
        setVisible(true)
        r.set(radius)
      }}
      onMouseLeave={() => {
        setVisible(false)
        r.set(0)
      }}
      data-glow={visible || undefined}
    >
      {children}
    </motion.div>
  )
}
