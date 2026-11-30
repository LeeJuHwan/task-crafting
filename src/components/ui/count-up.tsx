import { animate, useMotionValue, useReducedMotion, useTransform, motion } from 'motion/react'
import { useEffect } from 'react'

/** 숫자가 0에서 목표값까지 올라간다. 소수 자릿수를 지킨다 */
export function CountUp({ value, digits = 0, suffix = '' }: { value: number; digits?: number; suffix?: string }) {
  const reduce = useReducedMotion()
  const mv = useMotionValue(reduce ? value : 0)
  const text = useTransform(mv, (v) => v.toFixed(digits) + suffix)
  useEffect(() => {
    if (reduce) {
      mv.set(value)
      return
    }
    const c = animate(mv, value, { duration: 0.9, ease: [0.2, 0, 0, 1] })
    return () => c.stop()
  }, [value, reduce, mv])
  return (
    <>
      <motion.span aria-hidden="true">{text}</motion.span>
      <span className="sr">
        {value.toFixed(digits)}
        {suffix}
      </span>
    </>
  )
}
