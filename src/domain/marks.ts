import { relatable, type BoardState } from './reduce'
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

export function pendingAfter(card: Card, state: BoardState, config: Config): Card[] {
  return card.after
    .map((id) => relatable(state)[id])
    .filter((c): c is Card => !!c && config.statuses.find((s) => s.id === c.statusId)?.meaning !== 'done')
}

export function dependents(card: Card, state: BoardState): Card[] {
  return Object.values(relatable(state)).filter((c) => c.after.includes(card.id))
}

export function childProgress(card: Card, state: BoardState, config: Config): { done: number; total: number } | null {
  const kids = Object.values(relatable(state)).filter((c) => c.parentId === card.id)
  if (!kids.length) return null
  return { done: kids.filter((k) => config.statuses.find((s) => s.id === k.statusId)?.meaning === 'done').length, total: kids.length }
}

export function overdue(card: Card, now: number): boolean {
  if (!card.due) return false
  const d = new Date(now)
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return card.due < today
}
