import type { Config, StoredEvent, WorkEvent } from '../domain/types'
import type { Repo } from './repo'

/** 메모리에만 담는 저장소. 미리보기처럼 기록을 남기면 안 되는 곳에서 쓴다 */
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
