import { openDB, type IDBPDatabase } from 'idb'
import type { Config, StoredEvent, WorkEvent } from '../domain/types'
import type { Repo } from './repo'

const DB = 'flow'

export function createIdbRepo(): Repo {
  let db: Promise<IDBPDatabase> | null = null
  const open = () =>
    (db ??= openDB(DB, 1, {
      upgrade(d) {
        d.createObjectStore('events', { keyPath: 'seq', autoIncrement: true })
        d.createObjectStore('meta')
      },
    }))
  return {
    async loadEvents() {
      return (await (await open()).getAll('events')) as StoredEvent[]
    },
    async appendEvent(e) {
      const seq = (await (await open()).add('events', e as WorkEvent)) as number
      return { ...e, seq }
    },
    async loadConfig() {
      return ((await (await open()).get('meta', 'config')) as Config | undefined) ?? null
    },
    async saveConfig(c) {
      await (await open()).put('meta', c, 'config')
    },
    async replaceAll(events, config) {
      const d = await open()
      const tx = d.transaction(['events', 'meta'], 'readwrite')
      await tx.objectStore('events').clear()
      for (const e of events) {
        const { seq: _seq, ...rest } = e as WorkEvent & { seq?: number }
        void _seq
        await tx.objectStore('events').add(rest)
      }
      await tx.objectStore('meta').put(config, 'config')
      await tx.done
    },
  }
}
