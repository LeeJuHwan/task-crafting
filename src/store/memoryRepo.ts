import type { Config, StoredEvent, WorkEvent } from '../domain/types'
import type { Repo } from './repo'

export function createMemoryRepo(events: WorkEvent[], config: Config): Repo {
  let list: StoredEvent[] = events.map((e, i) => ({ ...e, seq: i + 1 }))
  let cfg = config
  return {
    async loadEvents() {
      return [...list]
    },
    async appendEvent(e) {
      const stored = { ...e, seq: (list[list.length - 1]?.seq ?? 0) + 1 }
      list = [...list, stored]
      return stored
    },
    async loadConfig() {
      return cfg
    },
    async saveConfig(c) {
      cfg = c
    },
    async replaceAll(ev, c) {
      list = ev.map((e, i) => ({ ...e, seq: i + 1 }))
      cfg = c
    },
  }
}
