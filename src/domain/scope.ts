import { relatable, type BoardState } from './reduce'
import type { Card, Config, WorkEvent } from './types'
import { t } from '../i18n'

export type Scope = string

export const ALL: Scope = 'all'

export function groupOfLane(config: Config, laneId: string | null | undefined): string | null {
  const groups = config.groups ?? []
  if (!groups.length) return null
  const lane = laneId ? config.lanes.find((l) => l.id === laneId) : undefined
  const g = lane?.groupId
  return g && groups.some((x) => x.id === g) ? g : groups[0].id
}

export function groupOfCard(config: Config, card: Pick<Card, 'laneId'>): string | null {
  return groupOfLane(config, card.laneId)
}

export function validScope(config: Config, scope: Scope | null | undefined): Scope {
  if (!scope || scope === ALL) return ALL
  if (scope.startsWith('lane:')) return config.lanes.some((l) => l.id === scope.slice(5) && !l.archived) ? scope : ALL
  return (config.groups ?? []).some((g) => g.id === scope) ? scope : ALL
}

export function scopeName(config: Config, scope: Scope): string {
  if (scope === ALL) return t('전체')
  if (scope.startsWith('lane:')) return config.lanes.find((l) => l.id === scope.slice(5))?.name ?? t('전체')
  return config.groups?.find((g) => g.id === scope)?.name ?? t('전체')
}

export function inScope(config: Config, scope: Scope, card: Pick<Card, 'laneId'>): boolean {
  if (scope === ALL) return true
  if (scope.startsWith('lane:')) return card.laneId === scope.slice(5)
  return groupOfCard(config, card) === scope
}

export function scopeLimit(config: Config, scope: Scope): number {
  const groups = config.groups ?? []
  if (!groups.length) return config.rules.wipLimit
  if (scope === ALL) return groups.reduce((n, g) => n + g.wipLimit, 0)
  const gid = scope.startsWith('lane:') ? groupOfLane(config, scope.slice(5)) : scope
  return groups.find((g) => g.id === gid)?.wipLimit ?? config.rules.wipLimit
}

export interface Snapshot {
  events: WorkEvent[]
  state: BoardState
  config: Config
}

export function scoped<T extends Snapshot>(snap: T, scope: Scope): T {
  const { config, state, events } = snap
  const limit = scopeLimit(config, scope)
  if (scope === ALL) return limit === config.rules.wipLimit ? snap : { ...snap, config: { ...config, rules: { ...config.rules, wipLimit: limit } } }
  const keep = new Set(Object.values(state.cards).filter((c) => inScope(config, scope, c)).map((c) => c.id))
  const cards: BoardState['cards'] = {}
  for (const id of keep) cards[id] = state.cards[id]
  const columns: BoardState['columns'] = {}
  for (const [k, ids] of Object.entries(state.columns)) columns[k] = ids.filter((id) => keep.has(id))
  const lanes = scope.startsWith('lane:') ? config.lanes.filter((l) => l.id === scope.slice(5)) : config.lanes.filter((l) => groupOfLane(config, l.id) === scope)
  return {
    ...snap,
    events: events.filter((e) => !('id' in e) || keep.has(e.id)),
    state: { cards, columns, all: relatable(state) },
    config: { ...config, lanes, rules: { ...config.rules, wipLimit: limit } },
  }
}

export function waitReasons(state: BoardState, config: Config, card: Pick<Card, 'laneId'>): string[] {
  const g = groupOfCard(config, card)
  const pool = Object.values(state.cards)
    .filter((c) => c.waitingOn.trim() && (g == null || groupOfCard(config, c) === g))
    .sort((a, b) => b.enteredAt - a.enteredAt)
  return [...new Set(pool.map((c) => c.waitingOn.trim()))]
}
