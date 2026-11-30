import { motion } from 'motion/react'
import { useId, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface PillOption {
  id: string
  label: ReactNode
  /** 앞에 붙는 색 점 */
  color?: string
}

/**
 * Aceternity Tabs의 미끄러지는 알약을 한 개만 고르는 선택지로 쓴 것.
 * 고른 항목 뒤로 알약이 미끄러져 움직인다.
 */
export function PillSelect({ options, value, onChange, label, className, multi }: { options: PillOption[]; value: string | string[] | null; onChange: (id: string) => void; label: string; className?: string; multi?: boolean }) {
  const uid = useId()
  const isOn = (id: string) => (Array.isArray(value) ? value.includes(id) : value === id)
  return (
    <div className={cn('pill-select', multi && 'multi', className)} role="group" aria-label={label}>
      {options.map((o) => {
        const on = isOn(o.id)
        return (
          <button key={o.id} type="button" aria-pressed={on} onClick={() => onChange(o.id)} className={cn('pill', on && 'on')}>
            {on && !multi && <motion.span layoutId={`pill-${uid}`} className="pill-bg" transition={{ type: 'spring', bounce: 0.22, duration: 0.45 }} />}
            {on && multi && <motion.span className="pill-bg" initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', bounce: 0.3, duration: 0.35 }} />}
            <span className="pill-in">
              {o.color && <i className="pill-dot" style={{ background: o.color }} />}
              {multi && <i className={cn('pill-check', on && 'on')} aria-hidden="true" />}
              {o.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
