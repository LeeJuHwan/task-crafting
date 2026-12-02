import type { BoardState } from './reduce'
import { DAY, dayStart } from './time'
import { DEFAULT_WORK_HOURS, type Config, type Meaning, type WorkEvent, type WorkHours } from './types'
import { isEn } from '../i18n'

export interface Hold {
  id: string
  at: number
  reason: string
  minutes: number | null
  end: number | null
}

export function holdsOf(events: WorkEvent[]): Hold[] {
  const list: (Hold & { noted: boolean })[] = []
  const byKey = new Map<string, Hold & { noted: boolean }>()
  const open = new Map<string, Hold & { noted: boolean }>()
  const status = new Map<string, string>()
  const stop = (id: string, at: number) => {
    const h = open.get(id)
    if (!h) return
    h.end = at
    open.delete(id)
  }
  for (const e of events) {
    if (e.type === 'created') status.set(e.id, e.statusId)
    else if (e.type === 'moved') {
      if (status.get(e.id) !== e.to) stop(e.id, e.at)
      status.set(e.id, e.to)
    } else if (e.type === 'deleted') stop(e.id, e.at)
    else if (e.type === 'interruptEnded') {
      if (open.get(e.id)?.at === e.of) stop(e.id, e.at)
    } else if (e.type === 'interrupted') {
      stop(e.id, e.at)
      const h = { id: e.id, at: e.at, reason: e.reason?.trim() ?? '', minutes: e.minutes ?? null, end: null, noted: e.minutes != null }
      list.push(h)
      byKey.set(`${e.id}:${e.at}`, h)
      if (e.timed) open.set(e.id, h)
    } else if (e.type === 'interruptNoted') {
      const h = byKey.get(`${e.id}:${e.of}`)
      if (!h) continue
      if (e.reason !== undefined) h.reason = e.reason.trim()
      if (e.minutes !== undefined) {
        h.minutes = e.minutes || null
        h.noted = true
      }
    } else if (e.type === 'interruptRemoved') {
      const h = byKey.get(`${e.id}:${e.of}`)
      if (!h) continue
      byKey.delete(`${e.id}:${e.of}`)
      if (open.get(e.id) === h) open.delete(e.id)
      list.splice(list.indexOf(h), 1)
    }
  }
  return list.map(({ noted, ...h }) => (noted || h.end == null ? h : { ...h, minutes: Math.max(1, Math.round((h.end - h.at) / 60_000)) }))
}

export function workMs(from: number, to: number, wh: WorkHours): number {
  if (to <= from) return 0
  if (wh.start <= 0 && wh.end >= 24 && wh.weekends) return to - from
  let total = 0
  for (let d = dayStart(from); d < to; d = dayStart(d + DAY + 2 * 3_600_000)) {
    const wd = new Date(d).getDay()
    if (!wh.weekends && (wd === 0 || wd === 6)) continue
    const a = Math.max(from, d + wh.start * 3_600_000)
    const b = Math.min(to, d + wh.end * 3_600_000)
    if (b > a) total += b - a
  }
  return total
}

export interface CardTime {
  id: string
  active: number
  wait: number
  holds: number
  holdMs: number
  reasons: string[]
  done: boolean
}

export interface TimeReport {
  start: number
  end: number
  cards: CardTime[]
  active: number
  wait: number
  holds: number
  holdMs: number
  reasons: { reason: string; n: number; ms: number }[]
  stops: { reason: string; n: number; ms: number }[]
}

export function timeReport(events: WorkEvent[], state: BoardState, config: Config, start: number, end: number, now: number): TimeReport {
  const until = Math.min(end, now)
  const wh = config.rules.workHours ?? DEFAULT_WORK_HOURS
  const seg: Record<string, { meaning: Meaning | null; since: number; label: string }> = {}
  const stopMap = new Map<string, { ids: Set<string>; ms: number }>()
  const nameOf = (statusId: string) => config.statuses.find((s) => s.id === statusId)?.name ?? ''
  const out: Record<string, CardTime> = {}
  const row = (id: string) => (out[id] ??= { id, active: 0, wait: 0, holds: 0, holdMs: 0, reasons: [], done: false })

  const close = (id: string, at: number) => {
    const s = seg[id]
    if (!s) return
    const k = s.meaning === 'active' ? 'active' : s.meaning === 'waiting' ? 'wait' : null
    const a = Math.max(s.since, start)
    const b = Math.min(at, until)
    if (k && b > a) {
      const ms = workMs(a, b, wh)
      row(id)[k] += ms
      if (k === 'wait' && ms > 0) {
        const g = stopMap.get(s.label) ?? { ids: new Set<string>(), ms: 0 }
        g.ids.add(id)
        g.ms += ms
        stopMap.set(s.label, g)
      }
    }
    s.since = at
  }

  for (const e of events) {
    if (e.at >= until) break
    if (!('id' in e)) continue
    switch (e.type) {
      case 'created':
        seg[e.id] = { meaning: e.meaning, since: e.at, label: e.waitingOn?.trim() || nameOf(e.statusId) }
        break
      case 'restored':
        seg[e.id] = { meaning: config.statuses.find((s) => s.id === e.snapshot.statusId)?.meaning ?? null, since: e.at, label: e.snapshot.waitingOn?.trim() || nameOf(e.snapshot.statusId) }
        break
      case 'moved':
        if (!seg[e.id]) break
        close(e.id, e.at)
        seg[e.id].meaning = e.meaning
        seg[e.id].label = e.waitingOn?.trim() || nameOf(e.to)
        if (e.at >= start) row(e.id).done = e.meaning === 'done'
        break
      case 'edited':
        if (!seg[e.id] || e.patch.waitingOn == null) break
        close(e.id, e.at)
        seg[e.id].label = e.patch.waitingOn.trim() || seg[e.id].label
        break
      case 'deleted':
        close(e.id, e.at)
        delete seg[e.id]
        break
    }
  }
  Object.keys(seg).forEach((id) => close(id, until))

  const reasonMap = new Map<string, { n: number; ms: number }>()
  for (const h of holdsOf(events)) {
    if (h.at < start || h.at >= until) continue
    const r = row(h.id)
    r.holds++
    if (h.minutes) r.holdMs += h.minutes * 60_000
    if (h.reason && !r.reasons.includes(h.reason)) r.reasons.push(h.reason)
    const g = reasonMap.get(h.reason) ?? { n: 0, ms: 0 }
    g.n++
    if (h.minutes) g.ms += h.minutes * 60_000
    reasonMap.set(h.reason, g)
  }

  const parents = new Set(Object.values(state.cards).flatMap((c) => (c.parentId ? [c.parentId] : [])))
  const cards = Object.values(out)
    .filter((c) => state.cards[c.id] && !parents.has(c.id) && (c.active || c.wait || c.holds || c.done))
    .map((c) => ({ ...c, done: c.done && config.statuses.find((s) => s.id === state.cards[c.id].statusId)?.meaning === 'done' }))
    .sort((a, b) => b.holds - a.holds || b.active + b.wait - (a.active + a.wait))
  return {
    start,
    end,
    cards,
    active: cards.reduce((n, c) => n + c.active, 0),
    wait: cards.reduce((n, c) => n + c.wait, 0),
    holds: cards.reduce((n, c) => n + c.holds, 0),
    holdMs: cards.reduce((n, c) => n + c.holdMs, 0),
    reasons: [...reasonMap.entries()].map(([reason, g]) => ({ reason, ...g })).sort((a, b) => b.n - a.n || b.ms - a.ms),
    stops: [...stopMap.entries()]
      .map(([reason, g]) => ({ reason, ms: g.ms, n: [...g.ids].filter((id) => state.cards[id] && !parents.has(id)).length }))
      .filter((x) => x.n > 0)
      .sort((a, b) => b.ms - a.ms),
  }
}

export const effOf = (r: TimeReport) => (r.active + r.wait > 0 ? Math.round((r.active / (r.active + r.wait)) * 100) : null)

export function fmtHours(ms: number): string {
  const min = Math.round(ms / 60_000)
  const en = isEn()
  const M = en ? 'm' : '분'
  const H = en ? 'h' : '시간'
  const D = en ? 'd' : '일'
  if (min <= 0) return `0${M}`
  if (min < 60) return `${min}${M}`
  const h = Math.floor(min / 60)
  if (h < 24) return min % 60 && h < 10 ? `${h}${H} ${min % 60}${M}` : `${h}${H}`
  const d = Math.floor(h / 24)
  return h % 24 ? `${d}${D} ${h % 24}${H}` : `${d}${D}`
}

export const fmtMinutes = (m: number) => fmtHours(m * 60_000)
