import type { Card } from './domain/types'
import type { BoardStore } from './store/boardStore'

/**
 * 흐름이 올라가는 자리. 웹 브라우저와 Obsidian이 서로 다르게 채운다.
 * 화면은 이 인터페이스만 보고, 어디서 돌아가는지는 모른다.
 */
export interface Host {
  kind: 'web' | 'obsidian'
  /** 보기(보드·회고·지표·내 규칙)를 주소창 #과 맞출지. Obsidian에서는 주소창을 건드리지 않는다 */
  useHash: boolean
  /** 바깥에서 보내는 명령. 'capture'가 오면 작성하기를 연다 */
  events: EventTarget
  /** 접힘 같은 화면 설정을 기억하는 곳. 웹은 브라우저, Obsidian은 볼트별 저장소 */
  prefs: { get(key: string): string | null; set(key: string, value: string): void }
  /** 카드에 연결된 노트를 열고, 없으면 만든다. Obsidian에서만 있다 */
  openCardNote?: (card: Card, store: BoardStore) => Promise<void>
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
      /* 저장하지 못해도 이번에는 바뀐다 */
    }
  },
}

/** 아무것도 기억하지 않는 설정 저장소. 소개 페이지 미리보기에서 쓴다 */
export const memoryPrefs = (): Host['prefs'] => {
  const m = new Map<string, string>()
  return { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) }
}

export const webHost = (): Host => ({ kind: 'web', useHash: true, events: new EventTarget(), prefs: browserPrefs })
