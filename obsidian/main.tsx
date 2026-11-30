import { addIcon, ItemView, Notice, Plugin, PluginSettingTab, Setting, TFile, normalizePath, type App, type WorkspaceLeaf } from 'obsidian'
import { MotionConfig } from 'motion/react'
import { createRoot, type Root } from 'react-dom/client'
import App_ from '../src/App'
import { BoardStore } from '../src/store/boardStore'
import type { Host } from '../src/host'
import { AppCtx, type AppApi } from '../src/ui/context'
import { RulesView } from '../src/ui/RulesView'
import { VaultRepo } from './vaultRepo'
import { openCardNote, writeRetroNote } from './notes'

const VIEW = 'task-crafting-board'
const ICON = 'task-crafting'
/** 겹친 스티키 두 장. 앱 안 로고와 같은 모양을 Obsidian 아이콘 색으로 그린다 */
const ICON_SVG =
  '<rect x="6" y="6" width="58" height="58" rx="8" fill="currentColor" opacity="0.45"/>' +
  '<rect x="36" y="36" width="58" height="58" rx="8" fill="currentColor"/>'

interface Settings {
  /** 기록 파일이 들어갈 폴더 */
  folder: string
  /** 다음 주에 바꿀 것을 적으면 회고 노트를 만든다 */
  retroNotes: boolean
}
const DEFAULTS: Settings = { folder: 'TaskCrafting', retroNotes: true }
/** 예전 버전이 쓰던 기본 폴더. 거기에 기록이 있으면 옮기지 않고 그대로 쓴다 */
const LEGACY_FOLDERS = ['task-crafting', '흐름']

export default class FlowPlugin extends Plugin {
  settings: Settings = DEFAULTS
  repo!: VaultRepo
  store!: BoardStore
  host!: Host
  private seenEvents = 0

  async onload() {
    const saved = (await this.loadData()) as Partial<Settings> | null
    this.settings = { ...DEFAULTS, ...saved }
    let markReady: () => void = () => {}
    const ready = new Promise<void>((r) => (markReady = r))
    this.repo = new VaultRepo(this.app, `${this.settings.folder}/flow.json`, ready)
    this.store = new BoardStore(this.repo)
    this.host = {
      kind: 'obsidian',
      useHash: false,
      events: new EventTarget(),
      prefs: {
        get: (key) => {
          const v: unknown = this.app.loadLocalStorage(key)
          return typeof v === 'string' ? v : null
        },
        set: (key, value) => this.app.saveLocalStorage(key, value),
      },
      openCardNote: (card, store) => openCardNote(this.app, this.settings.folder, card, store),
    }

    // 볼트를 다 읽은 뒤에 기록을 불러온다. 그 전에는 파일이 없는 것처럼 보인다
    this.app.workspace.onLayoutReady(async () => {
      await this.migrate(!saved?.folder)
      this.repo.setPath(`${this.settings.folder}/flow.json`)
      markReady()
      await this.store.init()
      this.seenEvents = this.store.get().events.length

      // '다음 주에 바꿀 것'을 남기면 그 주 회고를 노트로 쓴다
      this.register(
        this.store.subscribe(() => {
          const { events } = this.store.get()
          const fresh = events.slice(this.seenEvents)
          this.seenEvents = events.length
          if (!this.settings.retroNotes) return
          for (const e of fresh)
            if (e.type === 'reflected')
              void writeRetroNote(this.app, this.settings.folder, this.store, e.week).then((p) => new Notice(`회고 노트를 남겼어요: ${p}`))
        }),
      )

      // 다른 기기에서 기록 파일이 바뀌면 다시 읽는다
      this.registerEvent(
        this.app.vault.on('modify', async (f) => {
          if (!(f instanceof TFile) || f.path !== this.repo.path) return
          const now = await this.app.vault.read(f)
          if (now === this.repo.lastWritten) return
          this.repo.forget()
          await this.store.init()
          this.seenEvents = this.store.get().events.length
        }),
      )
    })

    addIcon(ICON, ICON_SVG)
    this.registerView(VIEW, (leaf) => new FlowView(leaf, this))
    this.addRibbonIcon(ICON, 'Open board', () => void this.openBoard())
    this.addCommand({ id: 'open-board', name: 'Open board', callback: () => void this.openView('board') })
    this.addCommand({ id: 'open-review', name: 'Open weekly review', callback: () => void this.openView('review') })
    this.addCommand({ id: 'open-metrics', name: 'Open metrics', callback: () => void this.openView('metrics') })
    this.addCommand({
      id: 'capture',
      name: 'Add work',
      callback: async () => {
        await this.openBoard()
        // 화면이 막 열렸으면 그려질 때까지 잠깐 기다린다
        window.setTimeout(() => this.host.events.dispatchEvent(new Event('capture')), 60)
      },
    })
    this.addCommand({
      id: 'retro-note',
      name: "Write this week's review note",
      callback: async () => {
        const p = await writeRetroNote(this.app, this.settings.folder, this.store, Date.now())
        const f = this.app.vault.getAbstractFileByPath(p)
        if (f instanceof TFile) await this.app.workspace.getLeaf('tab').openFile(f)
      },
    })
    this.addCommand({
      id: 'import-backup',
      name: 'Import backup file',
      callback: () => {
        // 웹 버전에서 내보낸 백업(JSON)으로 보드 전체를 바꾼다
        const input = activeDocument.body.createEl('input', { type: 'file', attr: { accept: 'application/json,.json' } })
        input.hide()
        input.addEventListener('change', () => {
          const f = input.files?.[0]
          input.remove()
          if (!f) return
          void f
            .text()
            .then((t) => this.store.importData(JSON.parse(t)))
            .then(() => new Notice('백업을 불러왔어요'))
            .catch(() => new Notice('백업 파일이 맞는지 확인해 주세요'))
        })
        input.click()
      },
    })
    this.addSettingTab(new FlowSettingTab(this.app, this))
  }

  /** 예전 기본 폴더에 기록이 있으면 파일을 옮기지 않고 그 폴더를 계속 쓴다 */
  private async migrate(useDefault: boolean) {
    if (!useDefault) return
    const vault = this.app.vault
    if (vault.getAbstractFileByPath(`${DEFAULTS.folder}/flow.json`)) return
    const legacy = LEGACY_FOLDERS.find((f) => vault.getAbstractFileByPath(`${f}/flow.json`) instanceof TFile)
    if (legacy) {
      this.settings.folder = legacy
      await this.saveData(this.settings)
    }
  }

  onunload() {
    void this.repo.flush()
  }

  async openBoard() {
    const { workspace } = this.app
    let leaf = workspace.getLeavesOfType(VIEW)[0]
    if (!leaf) {
      leaf = workspace.getLeaf('tab')
      await leaf.setViewState({ type: VIEW, active: true })
    }
    await workspace.revealLeaf(leaf)
  }

  /** 보드를 열고 원하는 화면(보드·회고·지표)으로 옮긴다 */
  async openView(view: 'board' | 'review' | 'metrics') {
    await this.openBoard()
    // 화면이 막 열렸으면 그려질 때까지 잠깐 기다린다
    window.setTimeout(() => this.host.events.dispatchEvent(new CustomEvent('navigate', { detail: view })), 60)
  }

  async changeFolder(folder: string) {
    await this.repo.flush()
    this.settings.folder = normalizePath(folder.trim() || DEFAULTS.folder)
    await this.saveData(this.settings)
    new Notice('폴더를 바꿨어요. Obsidian을 다시 열면 새 폴더의 flow.json을 써요.')
  }
}

class FlowView extends ItemView {
  private root: Root | null = null
  private plugin: FlowPlugin
  constructor(leaf: WorkspaceLeaf, plugin: FlowPlugin) {
    super(leaf)
    this.plugin = plugin
  }
  getViewType() {
    return VIEW
  }
  getDisplayText() {
    return 'TaskCrafting'
  }
  getIcon() {
    return ICON
  }
  async onOpen() {
    this.contentEl.empty()
    this.contentEl.addClass('flow-view-content')
    this.root = createRoot(this.contentEl)
    // Obsidian은 aria-label이 있는 요소마다 말풍선을 띄운다. 흐름은 자체 말풍선을 쓰므로 화면 안에서는 막는다.
    // React가 이 칸에 먼저 이벤트를 걸어 두므로, 여기서 멈춰도 흐름의 마우스 동작은 그대로다
    this.registerDomEvent(this.contentEl, 'mouseover', (e) => e.stopPropagation())
    this.root.render(
      <MotionConfig reducedMotion="user">
        <App_ store={this.plugin.store} host={this.plugin.host} />
      </MotionConfig>,
    )
  }
  async onClose() {
    this.root?.unmount()
    this.root = null
  }
}

class FlowSettingTab extends PluginSettingTab {
  private plugin: FlowPlugin
  private root: Root | null = null
  constructor(app: App, plugin: FlowPlugin) {
    super(app, plugin)
    this.plugin = plugin
  }
  display() {
    const { containerEl } = this
    containerEl.empty()
    new Setting(containerEl)
      .setName('데이터 폴더')
      .setDesc('규칙과 모든 기록이 이 폴더의 flow.json 한 파일에 저장돼요. 카드 노트는 cards/, 회고 노트는 reviews/ 아래에 만들어져요.')
      .addText((t) =>
        t.setValue(this.plugin.settings.folder).onChange(async (v) => {
          if (v.trim()) await this.plugin.changeFolder(v)
        }),
      )
    new Setting(containerEl)
      .setName('회고 노트 자동으로 쓰기')
      .setDesc('회고에서 "다음 주에 바꿀 것"을 붙여 두면 그 주 회고가 reviews/YYYY-Www.md 노트로 남아요.')
      .addToggle((t) =>
        t.setValue(this.plugin.settings.retroNotes).onChange(async (v) => {
          this.plugin.settings.retroNotes = v
          await this.plugin.saveData(this.plugin.settings)
        }),
      )
    new Setting(containerEl).setName('내 규칙').setHeading()
    const host = containerEl.createDiv({ cls: 'flow-settings' })
    const api: AppApi = {
      store: this.plugin.store,
      host: this.plugin.host,
      toast: (m) => new Notice(m),
      ask: async () => null,
      confirm: async () => true,
      openCard: () => {},
      shakeActive: () => {},
    }
    this.root = createRoot(host)
    this.root.render(
      <AppCtx.Provider value={api}>
        <div className="flow">
          <RulesView />
        </div>
      </AppCtx.Provider>,
    )
  }
  hide() {
    this.root?.unmount()
    this.root = null
  }
}
