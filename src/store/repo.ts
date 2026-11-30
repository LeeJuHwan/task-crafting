import type { Config, StoredEvent, WorkEvent } from '../domain/types'

/** 저장소 경계. 웹에서는 IndexedDB, 데스크탑(Tauri)에서는 SQLite 구현으로 바꾼다. */
export interface Repo {
  loadEvents(): Promise<StoredEvent[]>
  appendEvent(e: WorkEvent): Promise<StoredEvent>
  loadConfig(): Promise<Config | null>
  saveConfig(c: Config): Promise<void>
  /** 백업을 불러올 때 기록 전체를 바꾼다 */
  replaceAll(events: WorkEvent[], config: Config): Promise<void>
}
