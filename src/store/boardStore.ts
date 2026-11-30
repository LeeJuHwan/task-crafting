import { useSyncExternalStore } from 'react'
import { apply, replay, type BoardState } from '../domain/reduce'
import { DEFAULT_CONFIG, LEGACY_UNPLANNED, type Config, type StoredEvent, type WorkEvent } from '../domain/types'
import type { Repo } from './repo'

export interface Snapshot {
  ready: boolean
  config: Config
  events: StoredEvent[]
  state: BoardState
}

type DistributiveOmit<T, K extends keyof never> = T extends unknown ? Omit<T, K> : never
export type NewEvent = DistributiveOmit<WorkEvent, 'at'>

export class BoardStore {
  private snap: Snapshot
  private listeners = new Set<() => void>()
  private repo: Repo

  constructor(repo: Repo) {
    this.repo = repo
    this.snap = { ready: false, config: DEFAULT_CONFIG, events: [], state: replay([], DEFAULT_CONFIG) }
  }

  async init() {
    const [config, events] = await Promise.all([this.repo.loadConfig(), this.repo.loadEvents()])
    let cfg: Config = { ...DEFAULT_CONFIG, ...(config ?? {}) }
    // 옛 기록의 '끼어든 일'을 같은 이름의 표시로 옮긴다
    const legacy = events.some((e) => (e.type === 'created' && e.kind === 'unplanned') || (e.type === 'edited' && e.patch.kind === 'unplanned'))
    if (legacy && !cfg.marks.some((m) => m.id === LEGACY_UNPLANNED)) cfg = { ...cfg, marks: [...cfg.marks, { id: LEGACY_UNPLANNED, name: '계획에 없던 업무', meaning: 'unplanned' }] }
    // 예전 기본 이름(보관, 옵션)을 쓰던 기본 상태는 책의 표현인 백로그로 바꾼다. 사용자가 직접 지은 이름은 건드리지 않는다
    cfg = { ...cfg, statuses: cfg.statuses.map((s) => (s.id === 's-park' && (s.name === '보관' || s.name === '옵션') ? { ...s, name: '백로그' } : s)) }
    if (JSON.stringify(cfg) !== JSON.stringify(config)) await this.repo.saveConfig(cfg)
    events.sort((a, b) => a.seq - b.seq)
    this.set({ ready: true, config: cfg, events, state: replay(events, cfg) })
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  get = () => this.snap

  private set(s: Snapshot) {
    this.snap = s
    this.listeners.forEach((l) => l())
  }

  async dispatch(e: NewEvent) {
    const full = { ...e, at: Date.now() } as WorkEvent
    const stored = await this.repo.appendEvent(full)
    const state = structuredClone(this.snap.state)
    apply(state, stored)
    this.set({ ...this.snap, events: [...this.snap.events, stored], state })
  }

  /** 백업 파일 내용 */
  exportData() {
    const { config, events } = this.snap
    return { app: 'flow', version: 1, exportedAt: new Date().toISOString(), config, events: events.map(({ seq: _seq, ...e }) => (void _seq, e)) }
  }

  /** 백업을 불러와 보드 전체를 바꾼다. 형식이 맞지 않으면 오류를 던진다. */
  async importData(raw: unknown) {
    const d = raw as { app?: string; config?: Config; events?: WorkEvent[] }
    if (!d || d.app !== 'flow' || !Array.isArray(d.events) || !d.config || !Array.isArray(d.config.statuses)) throw new Error('흐름 백업 파일이 아니에요')
    const events = [...d.events].sort((a, b) => a.at - b.at)
    await this.repo.replaceAll(events, { ...DEFAULT_CONFIG, ...d.config })
    await this.init()
  }

  async setConfig(config: Config) {
    await this.repo.saveConfig(config)
    this.set({ ...this.snap, config, state: replay(this.snap.events, config) })
  }
}

export function useBoard(store: BoardStore): Snapshot {
  return useSyncExternalStore(store.subscribe, store.get)
}

export const uid = () => Math.random().toString(36).slice(2, 10)
