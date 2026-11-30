import type { BoardState } from './reduce'
import { PAPER, type Card, type Config, type MarkMeaning } from './types'

export function hasMeaning(card: Card, config: Config, meaning: MarkMeaning): boolean {
  return card.marks.some((id) => config.marks.find((m) => m.id === id)?.meaning === meaning)
}
export const isUnplanned = (c: Card, cfg: Config) => hasMeaning(c, cfg, 'unplanned')
export const isBlocked = (c: Card, cfg: Config) => hasMeaning(c, cfg, 'blocked')
export const canCount = (cfg: Config, meaning: MarkMeaning) => cfg.marks.some((m) => m.meaning === meaning)

export function colorOf(card: Card, config: Config): string {
  return config.colors.find((c) => c.id === card.colorId)?.color ?? PAPER
}

/** 아직 끝나지 않은 선행 작업 */
export function pendingAfter(card: Card, state: BoardState, config: Config): Card[] {
  return card.after
    .map((id) => state.cards[id])
    .filter((c): c is Card => !!c && config.statuses.find((s) => s.id === c.statusId)?.meaning !== 'done')
}

/** 이 일이 끝나야 시작할 수 있는 일 */
export function dependents(card: Card, state: BoardState): Card[] {
  return Object.values(state.cards).filter((c) => c.after.includes(card.id))
}

/** 표제 카드의 하위 카드 진행 상태 */
export function childProgress(card: Card, state: BoardState, config: Config): { done: number; total: number } | null {
  const kids = Object.values(state.cards).filter((c) => c.parentId === card.id)
  if (!kids.length) return null
  return { done: kids.filter((k) => config.statuses.find((s) => s.id === k.statusId)?.meaning === 'done').length, total: kids.length }
}

/** 종료일이 지났는지 (오늘 날짜 기준) */
export function overdue(card: Card, now: number): boolean {
  if (!card.due) return false
  const d = new Date(now)
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return card.due < today
}
