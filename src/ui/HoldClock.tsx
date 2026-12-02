import { useEffect, useState } from 'react'
import { fmtHours } from '../domain/tracking'

export function useElapsed(since: number): string {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(t)
  }, [])
  return fmtHours(Math.max(0, now - since))
}

export function HoldClock({ since, label }: { since: number; label: string }) {
  return (
    <span className="st-hold">
      {label} {useElapsed(since)}
    </span>
  )
}
