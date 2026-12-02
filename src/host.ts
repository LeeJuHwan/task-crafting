import type { Card } from './domain/types'
import type { BoardStore } from './store/boardStore'

export interface Host {
  kind: 'web' | 'obsidian'
  useHash: boolean
  events: EventTarget
  prefs: { get(key: string): string | null; set(key: string, value: string): void }
  openCardNote?: (card: Card, store: BoardStore) => Promise<void>
  renderMarkdown?: (el: HTMLElement, markdown: string) => () => void
  openLink?: (link: string) => void
  noteNames?: () => string[]
  saveImage?: (blob: Blob, name: string) => Promise<string>
}

const browserPrefs: Host['prefs'] = {
  get(key) {
    try {
      return window.localStorage.getItem(key)
    } catch {
      return null
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, value)
    } catch {
      return
    }
  },
}

export const memoryPrefs = (): Host['prefs'] => {
  const m = new Map<string, string>()
  return { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) }
}

export const webHost = (): Host => ({ kind: 'web', useHash: true, events: new EventTarget(), prefs: browserPrefs })
