import type { Meaning, WorkEvent } from './types'

type Created = Extract<WorkEvent, { type: 'created' }>

export const isImport = (e: WorkEvent): boolean => e.type === 'created' && e.importedAt != null

export function forMetrics(events: WorkEvent[]): WorkEvent[] {
  const cut = new Map<string, number>()
  for (const e of events) if (e.type === 'created' && e.importedAt != null) cut.set(e.id, e.importedAt)
  if (!cut.size) return events
  const last = new Map<string, { created: Created; statusId: string; meaning: Meaning; waitingOn?: string }>()
  const out: WorkEvent[] = []
  const flushed = new Set<string>()
  const flush = (id: string) => {
    const s = last.get(id)
    if (!s || flushed.has(id)) return
    flushed.add(id)
    out.push({ ...s.created, at: cut.get(id) ?? s.created.at, statusId: s.statusId, meaning: s.meaning, waitingOn: s.waitingOn })
  }
  const sorted = [...events]
  for (const e of sorted) {
    for (const [id, at] of cut) if (!flushed.has(id) && e.at >= at && last.has(id)) flush(id)
    const id = 'id' in e ? e.id : null
    const at = id ? cut.get(id) : undefined
    if (id && at != null && e.at < at) {
      if (e.type === 'created') last.set(id, { created: e, statusId: e.statusId, meaning: e.meaning, waitingOn: e.waitingOn })
      else if (e.type === 'moved') {
        const s = last.get(id)
        if (s) last.set(id, { ...s, statusId: e.to, meaning: e.meaning, waitingOn: e.waitingOn ?? s.waitingOn })
      }
      continue
    }
    if (id && at != null && e.type === 'created') {
      if (!flushed.has(id)) {
        flushed.add(id)
        out.push(e)
      }
      continue
    }
    out.push(e)
  }
  for (const id of cut.keys()) flush(id)
  return out.sort((a, b) => a.at - b.at)
}
