import type { BoardState } from './reduce'
import type { Card, Config, WorkEvent } from './types'
import { isUnplanned } from './marks'
import { DAY } from './time'
import { forMetrics, isImport } from './imported'

export interface WaitSpan {
  id: string
  who: string
  days: number
  open: boolean
}

export interface WeekReport {
  start: number
  end: number
  done: Card[]
  planned: number
  unplanned: number
  maxActive: number
  overrides: { at: number; id: string; reason: string; over?: string }[]
  interruptions: Card[]
  leadMedian: number | null
  waits: WaitSpan[]
  flowTimeMedian: number | null
  maxLoad: number
}

export function weekReport(events: WorkEvent[], state: BoardState, config: Config, start: number, now: number, span = 7 * DAY): WeekReport {
  const end = start + span
  events = forMetrics(events)
  const doneIds = new Set<string>()
  const where: Record<string, string> = {}
  let active = 0
  let maxActive: number | null = null
  const overrides: WeekReport['overrides'] = []
  const removed = new Set(events.flatMap((e) => (e.type === 'overrideRemoved' ? [`${e.id}:${e.of}`] : [])))
  const interruptions: Card[] = []
  const openWait: Record<string, { at: number; who: string }> = {}
  const waits: WaitSpan[] = []
  const firstStart: Record<string, number> = {}
  let load = 0
  let maxLoad: number | null = null
  const started = (m: string | undefined) => m === 'active' || m === 'waiting'

  for (const e of events) {
    if (e.at >= end) break
    if (e.at >= start && maxActive === null) maxActive = active
    if (e.at >= start && maxLoad === null) maxLoad = load
    if (e.type === 'created' || e.type === 'moved') {
      const id = e.id
      const next = e.meaning
      const prev = where[id]
      if (prev !== next) {
        if (prev === 'active') active--
        if (next === 'active') active++
        if (started(prev)) load--
        if (started(next)) load++
        where[id] = next
        if (started(next) && firstStart[id] == null) firstStart[id] = e.at
      }
      if (prev === 'waiting' && next !== 'waiting' && openWait[id]) {
        if (e.at >= start) waits.push({ id, who: openWait[id].who, days: (e.at - openWait[id].at) / DAY, open: false })
        delete openWait[id]
      }
      if (next === 'waiting' && prev !== 'waiting') openWait[id] = { at: e.at, who: e.waitingOn ?? state.cards[id]?.waitingOn ?? '' }
      if (e.at >= start) {
        if (next === 'done' && !isImport(e)) doneIds.add(id)
        if (e.type === 'moved' && e.reason && e.at < end && !removed.has(`${id}:${e.at}`)) overrides.push({ at: e.at, id, reason: e.reason, over: e.over })
        if (e.type === 'created' && !isImport(e) && state.cards[id] && isUnplanned(state.cards[id], config)) interruptions.push(state.cards[id])
        maxActive = Math.max(maxActive ?? 0, active)
        maxLoad = Math.max(maxLoad ?? 0, load)
      }
    } else if (e.type === 'restored') {
      where[e.id] = where[e.id] ?? ''
    } else if (e.type === 'deleted') {
      if (where[e.id] === 'active') active--
      if (started(where[e.id])) load--
      delete where[e.id]
      delete openWait[e.id]
    }
  }
  if (maxActive === null) maxActive = active
  if (maxLoad === null) maxLoad = load
  const until = Math.min(end, now)
  if (until > start) Object.entries(openWait).forEach(([id, o]) => waits.push({ id, who: o.who, days: (until - o.at) / DAY, open: true }))
  waits.sort((a, b) => b.days - a.days)

  const parents = new Set(Object.values(state.cards).flatMap((c) => (c.parentId ? [c.parentId] : [])))
  const done = [...doneIds].map((id) => state.cards[id]).filter((c): c is Card => !!c && !parents.has(c.id) && c.doneAt != null && c.doneAt >= start && c.doneAt < end)
  done.sort((a, b) => (a.doneAt ?? 0) - (b.doneAt ?? 0))
  const native = done.filter((c) => c.importedAt == null)
  const leads = native.map((c) => ((c.doneAt ?? 0) - c.createdAt) / DAY).sort((a, b) => a - b)
  const planned = done.filter((c) => !isUnplanned(c, config)).length
  const flows = native.map((c) => ((c.doneAt ?? 0) - (firstStart[c.id] ?? c.createdAt)) / DAY).sort((a, b) => a - b)
  return {
    start,
    end,
    done,
    planned,
    unplanned: done.length - planned,
    maxActive,
    overrides,
    interruptions,
    leadMedian: leads.length ? leads[Math.floor((leads.length - 1) / 2)] : null,
    waits: waits.filter((w) => state.cards[w.id]),
    flowTimeMedian: flows.length ? flows[Math.floor((flows.length - 1) / 2)] : null,
    maxLoad,
  }
}
