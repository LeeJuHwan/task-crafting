import type { Config, StoredEvent, WorkEvent } from '../domain/types'

export interface Repo {
  loadEvents(): Promise<StoredEvent[]>
  appendEvent(e: WorkEvent): Promise<StoredEvent>
  loadConfig(): Promise<Config | null>
  saveConfig(c: Config): Promise<void>
  replaceAll(events: WorkEvent[], config: Config): Promise<void>
}
