import { relatable, type BoardState } from './reduce'
import type { Config, Meaning, WorkEvent } from './types'
import { daysSince, weekStart } from './time'
import { canCount, isBlocked, isUnplanned, pendingAfter } from './marks'
import { t } from '../i18n'

export function meaningOf(config: Config, statusId: string): Meaning | undefined {
  return config.statuses.find((s) => s.id === statusId)?.meaning
}

export function idsByMeaning(state: BoardState, config: Config, m: Meaning): string[] {
  return config.statuses.filter((s) => s.meaning === m).flatMap((s) => state.columns[s.id] ?? [])
}

export function isExpedite(card: { priorityId: string | null }, config: Config): boolean {
  const pid = config.rules.expedite?.priorityId
  return !!pid && card.priorityId === pid
}

export function parentIds(state: BoardState): Set<string> {
  const cards = relatable(state)
  return new Set(Object.values(cards).flatMap((c) => (c.parentId && cards[c.parentId] ? [c.parentId] : [])))
}

export function wipIds(state: BoardState, config: Config): string[] {
  const parents = parentIds(state)
  return idsByMeaning(state, config, 'active').filter((id) => !parents.has(id) && !isExpedite(state.cards[id], config))
}

export function expediteIds(state: BoardState, config: Config): string[] {
  const parents = parentIds(state)
  return idsByMeaning(state, config, 'active').filter((id) => !parents.has(id) && isExpedite(state.cards[id], config))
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
  const parents = parentIds(state)
  const done = [...doneIds].map((id) => state.cards[id]).filter((c) => c && !parents.has(c.id) && meaningOf(config, c.statusId) === 'done')
  const open = Object.values(state.cards).filter((c) => {
    const m = meaningOf(config, c.statusId)
    return m === 'queue' || m === 'active'
  })
  return {
    active: wipIds(state, config).length,
    wipLimit: config.rules.wipLimit,
    waiting: waitingIds.length,
    oldestWaitDays: waitingIds.reduce((mx, id) => Math.max(mx, daysSince(state.cards[id].enteredAt, now)), 0),
    blockingMe: open.filter((c) => c.blocking.trim()).length,
    doneThisWeek: done.length,
    plannedDoneThisWeek: done.filter((c) => !isUnplanned(c, config)).length,
    unplannedThisWeek: unplanned,
  }
}

export type ThiefKey = 'wip' | 'unplanned' | 'waiting' | 'neglected' | 'priority'

export interface Thief {
  key: ThiefKey
  name: string
  value: string
  note: string
  level: 'calm' | 'full' | 'alert'
  ids: Set<string>
}

export const NEGLECT_DAYS = 7
export const PRIORITY_CLASH = 2

export function isNeglected(meaning: Meaning | undefined, age: number, remindAfterDays: number): boolean {
  if (meaning === 'waiting') return age >= remindAfterDays
  if (meaning === 'queue' || meaning === 'active') return age >= NEGLECT_DAYS
  return false
}

export function thieves(events: WorkEvent[], state: BoardState, config: Config, now: number): Thief[] {
  const sum = flowSummary(events, state, config, now)
  const cards = Object.values(state.cards)
  const m = (id: string) => meaningOf(config, state.cards[id].statusId)
  const parents = parentIds(state)
  const open = cards.filter((c) => !parents.has(c.id) && ['queue', 'active', 'waiting'].includes(meaningOf(config, c.statusId) ?? ''))
  const activeIds = new Set(idsByMeaning(state, config, 'active'))
  const ws = weekStart(now)
  const unplannedIds = new Set(cards.filter((c) => isUnplanned(c, config) && (m(c.id) !== 'done' || (c.doneAt ?? 0) >= ws) && m(c.id) !== 'parked').map((c) => c.id))
  const stuck = open.filter((c) => m(c.id) === 'waiting' || isBlocked(c, config) || pendingAfter(c, state, config).length > 0)
  const blockingMe = open.filter((c) => c.blocking.trim())
  const waitIds = new Set([...stuck, ...blockingMe].map((c) => c.id))
  const canUnplanned = canCount(config, 'unplanned')
  const neglectIds = new Set(open.filter((c) => isNeglected(m(c.id), daysSince(c.enteredAt, now), config.rules.remindAfterDays)).map((c) => c.id))
  const limit = config.rules.wipLimit
  const overCols = config.statuses.filter((st) => st.limit != null && (state.columns[st.id]?.length ?? 0) > st.limit)
  const startedIds = new Set(open.filter((c) => m(c.id) === 'active' || m(c.id) === 'waiting').map((c) => c.id))
  const topPrio = config.priorities[0]
  const topIds = new Set(topPrio ? open.filter((c) => c.priorityId === topPrio.id && (m(c.id) === 'queue' || m(c.id) === 'active')).map((c) => c.id) : [])
  return [
    {
      key: 'wip',
      name: t('너무 많은 진행 중 업무'),
      value: `${sum.active}/${limit}`,
      note:
        sum.active > limit
          ? t('작업 중 한도를 {n}개 넘었어요', { n: sum.active - limit })
          : overCols.length
            ? t('{cols} 칸이 한도를 넘었어요', { cols: overCols.map((c) => c.name).join(', ') })
            : sum.active === limit
              ? t('꽉 찼어요. 시작하고 안 끝난 일 {n}장', { n: startedIds.size })
              : t('{left}자리 남았어요. 시작하고 안 끝난 일 {n}장', { left: limit - sum.active, n: startedIds.size }),
      level: sum.active > limit || overCols.length ? 'alert' : sum.active === limit ? 'full' : 'calm',
      ids: new Set([...activeIds, ...overCols.flatMap((c) => state.columns[c.id] ?? [])]),
    },
    {
      key: 'unplanned',
      name: t('계획에 없던 업무'),
      value: canUnplanned ? String(sum.unplannedThisWeek) : '?',
      note: !canUnplanned
        ? t('내 규칙에서 계획에 없던 업무로 계산할 표시를 만들면 보여요')
        : sum.unplannedThisWeek > sum.plannedDoneThisWeek && sum.unplannedThisWeek
          ? t('끝낸 계획한 업무 {n}장보다 많아요', { n: sum.plannedDoneThisWeek })
          : t('이번 주에 들어온 계획에 없던 업무'),
      level: canUnplanned && sum.unplannedThisWeek > sum.plannedDoneThisWeek && sum.unplannedThisWeek ? 'alert' : 'calm',
      ids: unplannedIds,
    },
    {
      key: 'waiting',
      name: t('의존성'),
      value: String(waitIds.size),
      note: t('막힌 일 {stuck}, 나를 기다리는 일 {mine}', { stuck: stuck.length, mine: blockingMe.length }) + (sum.oldestWaitDays ? t(', 최장 {n}일', { n: sum.oldestWaitDays }) : ''),
      level: blockingMe.length > 0 || sum.oldestWaitDays >= config.rules.remindAfterDays || stuck.some((c) => pendingAfter(c, state, config).length && m(c.id) === 'active') ? 'alert' : 'calm',
      ids: waitIds,
    },
    {
      key: 'neglected',
      name: t('방치된 업무'),
      value: String(neglectIds.size),
      note: neglectIds.size ? t('{n}일 넘게 같은 칸에 있어요', { n: NEGLECT_DAYS }) : t('오래 묵은 일이 없어요'),
      level: neglectIds.size ? 'alert' : 'calm',
      ids: neglectIds,
    },
    {
      key: 'priority',
      name: t('충돌하는 우선순위'),
      value: topPrio ? `${topIds.size}` : '?',
      note: !topPrio ? t('우선순위 등급이 있어야 셀 수 있어요') : topIds.size > PRIORITY_CLASH ? t('{p} 카드가 {n}장이에요. 무엇부터 할지 정해 주세요', { p: topPrio.name, n: topIds.size }) : t('{p} {n}장', { p: topPrio.name, n: topIds.size }),
      level: !topPrio ? 'calm' : topIds.size > PRIORITY_CLASH ? 'alert' : topIds.size === PRIORITY_CLASH ? 'full' : 'calm',
      ids: topIds,
    },
  ]
}
