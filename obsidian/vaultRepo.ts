import { normalizePath, TFile, type App } from 'obsidian'
import { DEFAULT_CONFIG, type Config, type StoredEvent, type WorkEvent } from '../src/domain/types'
import type { Repo } from '../src/store/repo'

interface FileData {
  app: 'flow'
  version: 1
  config: Config
  events: StoredEvent[]
}

/**
 * 볼트 안 파일 하나(기본 흐름/flow.json)에 규칙과 모든 기록을 담는다.
 * 기록은 한 줄에 하나씩 써서, 동기화 도구나 git으로 볼 때도 차이가 읽힌다.
 * 쓰기는 잠깐 모았다가 한 번에 한다.
 */
export class VaultRepo implements Repo {
  private data: FileData | null = null
  private timer: number | null = null
  private writing: Promise<void> = Promise.resolve()
  /** 마지막으로 직접 쓴 내용. 파일이 바뀌었다는 알림이 와도 이것과 같으면 내가 쓴 것이다 */
  lastWritten = ''
  private app: App
  path: string
  /** Obsidian이 볼트 파일 목록을 다 읽기 전에는 파일을 찾을 수 없어서, 그때까지 기다린다 */
  private ready: Promise<void>

  constructor(app: App, path: string, ready: Promise<void>) {
    this.app = app
    this.path = normalizePath(path)
    this.ready = ready
  }

  setPath(path: string) {
    this.path = normalizePath(path)
    this.data = null
  }

  private async load(): Promise<FileData> {
    await this.ready
    if (this.data) return this.data
    const vault = this.app.vault
    const file = vault.getAbstractFileByPath(this.path)
    if (file instanceof TFile) {
      const raw = await vault.read(file)
      this.lastWritten = raw
      try {
        const d = JSON.parse(raw) as Partial<FileData>
        this.data = { app: 'flow', version: 1, config: { ...DEFAULT_CONFIG, ...(d.config ?? {}) }, events: Array.isArray(d.events) ? d.events : [] }
      } catch {
        // 손상된 파일은 덮어쓰지 않도록 옆에 남겨 두고 새로 시작한다
        await vault.create(this.path.replace(/\.json$/, `.broken-${Date.now()}.json`), raw)
        this.data = { app: 'flow', version: 1, config: DEFAULT_CONFIG, events: [] }
      }
    } else {
      this.data = { app: 'flow', version: 1, config: DEFAULT_CONFIG, events: [] }
    }
    return this.data
  }

  /** 다른 기기에서 파일이 바뀌었을 때 다시 읽게 한다 */
  forget() {
    this.data = null
  }

  private serialize(d: FileData): string {
    const ev = d.events.map((e) => '    ' + JSON.stringify(e)).join(',\n')
    return `{\n  "app": "flow",\n  "version": 1,\n  "config": ${JSON.stringify(d.config, null, 2).replace(/\n/g, '\n  ')},\n  "events": [\n${ev}\n  ]\n}\n`
  }

  private schedule() {
    if (this.timer) window.clearTimeout(this.timer)
    this.timer = window.setTimeout(() => void this.flush(), 400)
  }

  async flush() {
    if (this.timer) {
      window.clearTimeout(this.timer)
      this.timer = null
    }
    if (!this.data) return
    const text = this.serialize(this.data)
    if (text === this.lastWritten) return
    this.writing = this.writing.then(async () => {
      const vault = this.app.vault
      const dir = this.path.split('/').slice(0, -1).join('/')
      if (dir && !vault.getAbstractFileByPath(dir)) await vault.createFolder(dir)
      this.lastWritten = text
      const file = vault.getAbstractFileByPath(this.path)
      if (file instanceof TFile) await vault.modify(file, text)
      else await vault.create(this.path, text)
    })
    await this.writing
  }

  async loadEvents() {
    return [...(await this.load()).events]
  }
  async loadConfig() {
    return (await this.load()).config
  }
  async appendEvent(e: WorkEvent): Promise<StoredEvent> {
    const d = await this.load()
    const seq = (d.events[d.events.length - 1]?.seq ?? 0) + 1
    const stored = { ...e, seq } as StoredEvent
    d.events.push(stored)
    this.schedule()
    return stored
  }
  async saveConfig(c: Config) {
    const d = await this.load()
    d.config = c
    this.schedule()
  }
  async replaceAll(events: WorkEvent[], config: Config) {
    const d = await this.load()
    d.config = config
    d.events = events.map((e, i) => ({ ...e, seq: i + 1 }) as StoredEvent)
    await this.flush()
  }
}
