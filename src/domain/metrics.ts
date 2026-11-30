import type { BoardState } from './reduce'
import type { Config, Meaning, WorkEvent } from './types'
import { daysSince, weekStart } from './time'
import { canCount, isBlocked, isUnplanned, pendingAfter } from './marks'

export function meaningOf(config: Config, statusId: string): Meaning | undefined {
  return config.statuses.find((s) => s.id === statusId)?.meaning
}

export function idsByMeaning(state: BoardState, config: Config, m: Meaning): string[] {
  return config.statuses.filter((s) => s.meaning === m).flatMap((s) => state.columns[s.id] ?? [])
}

export interface FlowSummary {
  active: number
  wipLimit: number
  waiting: number
  oldestWaitDays: number
  blockingMe: number
  doneThisWeek: number
  plannedDoneThisWeek: number
  unplannedThisWeek: number
}

export function flowSummary(events: WorkEvent[], state: BoardState, config: Config, now: number): FlowSummary {
  const ws = weekStart(now)
  const waitingIds = idsByMeaning(state, config, 'waiting')
  const doneIds = new Set<string>()
  let unplanned = 0
  for (const e of events) {
    if (e.at < ws) continue
    if ((e.type === 'moved' || e.type === 'created') && e.meaning === 'done') doneIds.add(e.id)
    if (e.type === 'created' && state.cards[e.id] && isUnplanned(state.cards[e.id], config)) unplanned++
  }
  const done = [...doneIds].map((id) => state.cards[id]).filter((c) => c && meaningOf(config, c.statusId) === 'done')
  const open = Object.values(state.cards).filter((c) => {
    const m = meaningOf(config, c.statusId)
    return m === 'queue' || m === 'active'
  })
  return {
    active: idsByMeaning(state, config, 'active').length,
    wipLimit: config.rules.wipLimit,
    waiting: waitingIds.length,
    oldestWaitDays: waitingIds.reduce((mx, id) => Math.max(mx, daysSince(state.cards[id].enteredAt, now)), 0),
    blockingMe: open.filter((c) => c.blocking.trim()).length,
    doneThisWeek: done.length,
    plannedDoneThisWeek: done.filter((c) => !isUnplanned(c, config)).length,
    unplannedThisWeek: unplanned,
  }
}

/** 업무 시각화의 시간 도둑. 보드 기록으로 바로 잴 수 있는 네 가지를 계산한다. */
export type ThiefKey = 'wip' | 'unplanned' | 'waiting' | 'neglected'

export interface Thief {
  key: ThiefKey
  name: string
  value: string
  note: string
  level: 'calm' | 'full' | 'alert'
  /** 보드에서 강조할 카드 */
  ids: Set<string>
}

export const NEGLECT_DAYS = 7

export function isNeglected(meaning: Meaning | undefined, age: number, remindAfterDays: number): boolean {
  if (meaning === 'waiting') return age >= remindAfterDays
  if (meaning === 'queue' || meaning === 'active') return age >= NEGLECT_DAYS
  return false
}

export function thieves(events: WorkEvent[], state: BoardState, config: Config, now: number): Thief[] {
  const sum = flowSummary(events, state, config, now)
  const cards = Object.values(state.cards)
  const m = (id: string) => meaningOf(config, state.cards[id].statusId)
  const open = cards.filter((c) => ['queue', 'active', 'waiting'].includes(meaningOf(config, c.statusId) ?? ''))
  const activeIds = new Set(idsByMeaning(state, config, 'active'))
  const ws = weekStart(now)
  const unplannedIds = new Set(cards.filter((c) => isUnplanned(c, config) && (m(c.id) !== 'done' || (c.doneAt ?? 0) >= ws) && m(c.id) !== 'parked').map((c) => c.id))
  // 내가 막힌 일: 대기 칸, 막힘 표시, 아직 안 끝난 선행 작업
  const stuck = open.filter((c) => m(c.id) === 'waiting' || isBlocked(c, config) || pendingAfter(c, state, config).length > 0)
  const blockingMe = open.filter((c) => c.blocking.trim())
  const waitIds = new Set([...stuck, ...blockingMe].map((c) => c.id))
  const canUnplanned = canCount(config, 'unplanned')
  const neglectIds = new Set(open.filter((c) => isNeglected(m(c.id), daysSince(c.enteredAt, now), config.rules.remindAfterDays)).map((c) => c.id))
  const limit = config.rules.wipLimit
  const overCols = config.statuses.filter((st) => st.limit != null && (state.columns[st.id]?.length ?? 0) > st.limit)
  const startedIds = new Set(open.filter((c) => m(c.id) === 'active' || m(c.id) === 'waiting').map((c) => c.id))
  return [
    {
      key: 'wip',
      name: '너무 많은 진행 중 업무',
      value: `${sum.active}/${limit}`,
      note:
        sum.active > limit
          ? `작업 중 한도를 ${sum.active - limit}개 넘었어요`
          : overCols.length
            ? `${overCols.map((c) => c.name).join(', ')} 칸이 한도를 넘었어요`
            : sum.active === limit
              ? `꽉 찼어요. 시작하고 안 끝난 일 ${startedIds.size}장`
              : `${limit - sum.active}자리 남았어요. 시작하고 안 끝난 일 ${startedIds.size}장`,
      level: sum.active > limit || overCols.length ? 'alert' : sum.active === limit ? 'full' : 'calm',
      ids: new Set([...activeIds, ...overCols.flatMap((c) => state.columns[c.id] ?? [])]),
    },
    {
      key: 'unplanned',
      name: '계획에 없던 업무',
      value: canUnplanned ? String(sum.unplannedThisWeek) : '?',
      note: !canUnplanned
        ? '내 규칙에서 계획에 없던 업무로 계산할 표시를 만들면 보여요'
        : sum.unplannedThisWeek > sum.plannedDoneThisWeek && sum.unplannedThisWeek
          ? `끝낸 계획한 업무 ${sum.plannedDoneThisWeek}장보다 많아요`
          : '이번 주에 들어온 계획에 없던 업무',
      level: canUnplanned && sum.unplannedThisWeek > sum.plannedDoneThisWeek && sum.unplannedThisWeek ? 'alert' : 'calm',
      ids: unplannedIds,
    },
    {
      key: 'waiting',
      name: '의존성',
      value: String(waitIds.size),
      note: `막힌 일 ${stuck.length}, 나를 기다리는 일 ${blockingMe.length}${sum.oldestWaitDays ? `, 최장 ${sum.oldestWaitDays}일` : ''}`,
      level: blockingMe.length > 0 || sum.oldestWaitDays >= config.rules.remindAfterDays || stuck.some((c) => pendingAfter(c, state, config).length && m(c.id) === 'active') ? 'alert' : 'calm',
      ids: waitIds,
    },
    {
      key: 'neglected',
      name: '방치된 업무',
      value: String(neglectIds.size),
      note: neglectIds.size ? `${NEGLECT_DAYS}일 넘게 같은 칸에 있어요` : '오래 묵은 일이 없어요',
      level: neglectIds.size ? 'alert' : 'calm',
      ids: neglectIds,
    },
  ]
}
