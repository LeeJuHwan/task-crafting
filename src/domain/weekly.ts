import type { BoardState } from './reduce'
import type { Card, Config, WorkEvent } from './types'
import { isUnplanned } from './marks'
import { DAY } from './time'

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
  /** 이 주에 동시에 진행에 있던 카드 수의 최대값 */
  maxActive: number
  overrides: { at: number; id: string; reason: string }[]
  interruptions: Card[]
  /** 적은 날부터 끝낸 날까지, 일 단위 중앙값 */
  leadMedian: number | null
  waits: WaitSpan[]
  /** 흐름 타임: 시작(작업 중이나 대기에 처음 들어간 때)부터 끝낸 때까지, 일 단위 중앙값 */
  flowTimeMedian: number | null
  /** 흐름 효율성: 끝낸 일의 작업 중 시간 / (작업 중 + 대기 시간) */
  efficiency: number | null
  activeDays: number
  waitDays: number
  /** 흐름 부하: 이 주에 시작했지만 끝나지 않은 일이 가장 많았을 때 */
  maxLoad: number
  /** 이 주에 다른 업무로 홀딩된 횟수와 많이 홀딩된 카드 */
  interruptCount: number
  interruptTop: { id: string; n: number }[]
}

/** 이동 기록에서 한 주의 흐름을 계산한다. 기록에 남은 의미(meaning)를 쓰므로 상태 이름이 바뀌어도 결과가 같다. */
export function weekReport(events: WorkEvent[], state: BoardState, config: Config, start: number, now: number): WeekReport {
  const end = start + 7 * DAY
  const doneIds = new Set<string>()
  const where: Record<string, string> = {}
  let active = 0
  let maxActive: number | null = null
  const overrides: WeekReport['overrides'] = []
  const interruptions: Card[] = []
  const openWait: Record<string, { at: number; who: string }> = {}
  const waits: WaitSpan[] = []
  const firstStart: Record<string, number> = {}
  const dots: Record<string, number> = {}
  const seg: Record<string, { m: string; at: number }> = {}
  const spent: Record<string, { active: number; wait: number }> = {}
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
        const sg = seg[id]
        if (sg) {
          const t = (spent[id] ??= { active: 0, wait: 0 })
          if (sg.m === 'active') t.active += e.at - sg.at
          if (sg.m === 'waiting') t.wait += e.at - sg.at
        }
        seg[id] = { m: next, at: e.at }
        if (started(next) && firstStart[id] == null) firstStart[id] = e.at
      }
      if (prev === 'waiting' && next !== 'waiting' && openWait[id]) {
        if (e.at >= start) waits.push({ id, who: openWait[id].who, days: (e.at - openWait[id].at) / DAY, open: false })
        delete openWait[id]
      }
      if (next === 'waiting' && prev !== 'waiting') openWait[id] = { at: e.at, who: e.waitingOn ?? state.cards[id]?.waitingOn ?? '' }
      if (e.at >= start) {
        if (next === 'done') doneIds.add(id)
        if (e.type === 'moved' && e.reason) overrides.push({ at: e.at, id, reason: e.reason })
        if (e.type === 'created' && state.cards[id] && isUnplanned(state.cards[id], config)) interruptions.push(state.cards[id])
        maxActive = Math.max(maxActive ?? 0, active)
        maxLoad = Math.max(maxLoad ?? 0, load)
      }
    } else if (e.type === 'restored') {
      where[e.id] = where[e.id] ?? ''
    } else if (e.type === 'interrupted') {
      if (e.at >= start) dots[e.id] = (dots[e.id] ?? 0) + 1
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

  const done = [...doneIds].map((id) => state.cards[id]).filter((c): c is Card => !!c && c.doneAt != null && c.doneAt >= start && c.doneAt < end)
  done.sort((a, b) => (a.doneAt ?? 0) - (b.doneAt ?? 0))
  const leads = done.map((c) => ((c.doneAt ?? 0) - c.createdAt) / DAY).sort((a, b) => a - b)
  const planned = done.filter((c) => !isUnplanned(c, config)).length
  const flows = done.map((c) => ((c.doneAt ?? 0) - (firstStart[c.id] ?? c.createdAt)) / DAY).sort((a, b) => a - b)
  const act = done.reduce((n, c) => n + (spent[c.id]?.active ?? 0), 0)
  const wt = done.reduce((n, c) => n + (spent[c.id]?.wait ?? 0), 0)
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
    efficiency: act + wt > 0 ? act / (act + wt) : null,
    activeDays: act / DAY,
    waitDays: wt / DAY,
    maxLoad,
    interruptCount: Object.values(dots).reduce((a, b) => a + b, 0),
    interruptTop: Object.entries(dots)
      .filter(([id]) => state.cards[id])
      .map(([id, n]) => ({ id, n }))
      .sort((a, b) => b.n - a.n)
      .slice(0, 5),
  }
}
