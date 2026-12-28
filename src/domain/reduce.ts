import { LEGACY_UNPLANNED, type Card, type Config, type WorkEvent } from './types'

export interface BoardState {
  cards: Record<string, Card>
  columns: Record<string, string[]>
  /** Set on a scoped state: every card on the board, so relations still resolve across lanes. */
  all?: Record<string, Card>
}

/** Cards to look relations (parent, children, prerequisites) up in, whatever the scope hides. */
export const relatable = (state: BoardState): Record<string, Card> => state.all ?? state.cards

export function emptyState(config: Config): BoardState {
  const columns: Record<string, string[]> = {}
  config.statuses.forEach((s) => (columns[s.id] = []))
  return { cards: {}, columns }
}

function col(state: BoardState, statusId: string): string[] {
  if (!state.columns[statusId]) state.columns[statusId] = []
  return state.columns[statusId]
}

function insert(list: string[], id: string, index: number | undefined) {
  const i = index == null || index > list.length ? list.length : Math.max(0, index)
  list.splice(i, 0, id)
}

function remove(list: string[], id: string) {
  const i = list.indexOf(id)
  if (i >= 0) list.splice(i, 1)
}

export function apply(state: BoardState, e: WorkEvent): void {
  switch (e.type) {
    case 'created': {
      state.cards[e.id] = {
        id: e.id,
        title: e.title,
        colorId: e.colorId ?? null,
        marks: e.marks ?? (e.kind === 'unplanned' ? [LEGACY_UNPLANNED] : []),
        priorityId: e.priorityId ?? null,
        after: [],
        laneId: e.laneId ?? null,
        parentId: null,
        ref: '',
        due: '',
        interrupts: 0,
        statusId: e.statusId,
        waitingOn: e.waitingOn ?? '',
        blocking: '',
        note: '',
        createdAt: e.at,
        enteredAt: e.at,
        doneAt: e.meaning === 'done' ? e.at : null,
      }
      insert(col(state, e.statusId), e.id, e.meaning === 'done' ? 0 : e.index)
      break
    }
    case 'moved': {
      const c = state.cards[e.id]
      if (!c) break
      remove(col(state, c.statusId), c.id)
      if (e.to !== c.statusId) c.holdSince = null
      c.statusId = e.to
      c.enteredAt = e.at
      c.doneAt = e.meaning === 'done' ? e.at : null
      if (e.waitingOn != null) c.waitingOn = e.waitingOn
      if (e.laneId !== undefined) c.laneId = e.laneId
      insert(col(state, e.to), c.id, e.meaning === 'done' && e.index == null ? 0 : e.index)
      break
    }
    case 'reordered': {
      const current = col(state, e.statusId)
      const next = e.ids.filter((id) => current.includes(id))
      current.forEach((id) => !next.includes(id) && next.push(id))
      state.columns[e.statusId] = next
      break
    }
    case 'edited': {
      const c = state.cards[e.id]
      if (!c) break
      const { kind, ...rest } = e.patch
      Object.assign(c, rest)
      if (kind === 'unplanned' && !c.marks.includes(LEGACY_UNPLANNED)) c.marks = [...c.marks, LEGACY_UNPLANNED]
      if (kind === 'planned') c.marks = c.marks.filter((m) => m !== LEGACY_UNPLANNED)
      break
    }
    case 'restored': {
      if (state.cards[e.id]) break
      state.cards[e.id] = { ...e.snapshot, after: [...e.snapshot.after], marks: [...e.snapshot.marks] }
      insert(col(state, e.snapshot.statusId), e.id, e.index)
      break
    }
    case 'interrupted': {
      const c = state.cards[e.id]
      if (c) {
        c.interrupts += 1
        c.holdSince = e.timed ? e.at : null
      }
      break
    }
    case 'interruptEnded': {
      const c = state.cards[e.id]
      if (c && c.holdSince === e.of) c.holdSince = null
      break
    }
    case 'interruptRemoved': {
      const c = state.cards[e.id]
      if (c) c.interrupts = Math.max(0, c.interrupts - 1)
      if (c && c.holdSince === e.of) c.holdSince = null
      break
    }
    case 'deleted': {
      const c = state.cards[e.id]
      if (!c) break
      remove(col(state, c.statusId), c.id)
      delete state.cards[e.id]
      Object.values(state.cards).forEach((x) => {
        x.after = x.after.filter((a) => a !== e.id)
        if (x.parentId === e.id) x.parentId = null
      })
      break
    }
  }
}

export function replay(events: WorkEvent[], config: Config): BoardState {
  const state = emptyState(config)
  events.forEach((e) => apply(state, e))
  return state
}
