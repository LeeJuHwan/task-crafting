export const DAY = 86_400_000
const WD = '일월화수목금토'

export function dayStart(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** 월요일 0시 */
export function weekStart(t: number): number {
  const d = new Date(dayStart(t))
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.getTime()
}

export function daysSince(t: number, now: number): number {
  return Math.max(0, Math.round((dayStart(now) - dayStart(t)) / DAY))
}

export function fmtDate(t: number): string {
  const d = new Date(t)
  return `${d.getMonth() + 1}/${d.getDate()} (${WD[d.getDay()]})`
}

export function fmtDateTime(t: number): string {
  const d = new Date(t)
  return `${fmtDate(t)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
