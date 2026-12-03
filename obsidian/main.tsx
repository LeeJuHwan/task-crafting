import { addIcon, Component, ItemView, MarkdownRenderer, Notice, Plugin, PluginSettingTab, Setting, TFile, setIcon, normalizePath, type App, type WorkspaceLeaf } from 'obsidian'
import { MotionConfig } from 'motion/react'
import { createRoot, type Root } from 'react-dom/client'
import App_ from '../src/App'
import { BoardStore } from '../src/store/boardStore'
import type { Host } from '../src/host'
import { AppCtx, type AppApi } from '../src/ui/context'
import { RulesView } from '../src/ui/RulesView'
import { VaultRepo } from './vaultRepo'
import { openCardNote, writeRetroNote } from './notes'
import { askPermission, checkNotify, permissionState, send, type NotifyState } from './notify'
import { detectLang, setLang, t, type LangPref } from '../src/i18n'
import * as obsidian from 'obsidian'

const VIEW = 'task-crafting-board'
const ICON = 'task-crafting'
const ICON_SVG =
  '<rect x="6" y="6" width="58" height="58" rx="8" fill="currentColor" opacity="0.45"/>' +
  '<rect x="36" y="36" width="58" height="58" rx="8" fill="currentColor"/>'

interface Settings {
  folder: string
  retroNotes: boolean
  notifyStuck: boolean
  notifyRetro: boolean
  notified: NotifyState
  language: LangPref
}
const DEFAULTS: Settings = { folder: 'TaskCrafting', retroNotes: true, notifyStuck: false, notifyRetro: false, notified: { stuck: {}, retro: 0 }, language: 'auto' }
const LEGACY_FOLDERS = ['task-crafting', '흐름']

export default class FlowPlugin extends Plugin {
  settings: Settings = DEFAULTS
  repo!: VaultRepo
  store!: BoardStore
  host!: Host
  private seenEvents = 0

  async onload() {
    const saved = (await this.loadData()) as Partial<Settings> | null
    this.settings = { ...DEFAULTS, ...saved, notified: { stuck: {}, retro: 0, ...saved?.notified } }
    this.applyLang()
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
      saveImage: async (blob, name) => {
        const dir = normalizePath(`${this.settings.folder}/captures`)
        if (!this.app.vault.getAbstractFileByPath(dir)) await this.app.vault.createFolder(dir)
        const safe = name.replace(/[\\/:*?"<>|#^[\]]/g, ' ').trim()
        let path = normalizePath(`${dir}/${safe}.png`)
        for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++) path = normalizePath(`${dir}/${safe} ${n}.png`)
        await this.app.vault.createBinary(path, await blob.arrayBuffer())
        return path
      },
      renderMarkdown: (el, markdown) => {
        const comp = new Component()
        comp.load()
        el.empty()
        void MarkdownRenderer.render(this.app, markdown, el, '', comp)
        const onClick = (e: MouseEvent) => {
          const a = (e.target as HTMLElement).closest('a.internal-link')
          const href = a?.getAttribute('data-href') ?? a?.getAttribute('href')
          if (!a || !href) return
          e.preventDefault()
          e.stopPropagation()
          void this.app.workspace.openLinkText(href, '', 'tab')
        }
        el.addEventListener('click', onClick)
        return () => {
          el.removeEventListener('click', onClick)
          comp.unload()
          el.empty()
        }
      },
      openLink: (link) => void this.app.workspace.openLinkText(link, '', 'tab'),
      noteNames: () => this.app.vault.getMarkdownFiles().map((f) => f.basename),
    }

    this.app.workspace.onLayoutReady(async () => {
      await this.migrate(!saved?.folder)
      this.repo.setPath(`${this.settings.folder}/flow.json`)
      markReady()
      await this.store.init()
      this.seenEvents = this.store.get().events.length

      this.register(
        this.store.subscribe(() => {
          const { events } = this.store.get()
          const fresh = events.slice(this.seenEvents)
          this.seenEvents = events.length
          if (!this.settings.retroNotes) return
          for (const e of fresh)
            if (e.type === 'reflected')
              void writeRetroNote(this.app, this.settings.folder, this.store, e.week).then((p) => new Notice(t('회고 노트를 남겼어요: {path}', { path: p })))
        }),
      )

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

      const notify = () => {
        const { notifyStuck: stuck, notifyRetro: retro } = this.settings
        if (!stuck && !retro) return
        const changed = checkNotify(this.store, { stuck, retro }, this.settings.notified, Date.now(), {
          card: (id) => void this.openBoard().then(() => window.setTimeout(() => this.host.events.dispatchEvent(new CustomEvent('open-card', { detail: id })), 60)),
          board: () => void this.openBoard(),
          retro: () => {
            this.host.prefs.set('flow:scale', 'day')
            void this.openView('review')
          },
        })
        if (changed) void this.saveData(this.settings)
      }
      notify()
      this.registerInterval(window.setInterval(notify, 5 * 60_000))
    })

    addIcon(ICON, ICON_SVG)
    this.registerView(VIEW, (leaf) => new FlowView(leaf, this))
    this.addRibbonIcon(ICON, t('보드 열기'), () => void this.openBoard())
    this.addCommand({ id: 'open-board', name: t('보드 열기'), callback: () => void this.openView('board') })
    this.addCommand({ id: 'open-review', name: t('회고 열기'), callback: () => void this.openView('review') })
    this.addCommand({ id: 'open-stats', name: t('지표 열기'), callback: () => void this.openView('metrics') })
    this.addCommand({
      id: 'capture',
      name: t('작성하기'),
      callback: async () => {
        await this.openBoard()
        window.setTimeout(() => this.host.events.dispatchEvent(new Event('capture')), 60)
      },
    })
    this.addCommand({
      id: 'search',
      name: t('할 일 찾기'),
      callback: async () => {
        if (!this.app.workspace.getLeavesOfType(VIEW).length) await this.openBoard()
        window.setTimeout(() => this.host.events.dispatchEvent(new Event('search')), 60)
      },
    })
    this.addCommand({
      id: 'snapshot',
      name: t('화면 캡처'),
      callback: async () => {
        if (!this.app.workspace.getLeavesOfType(VIEW).length) await this.openBoard()
        window.setTimeout(() => this.host.events.dispatchEvent(new Event('snapshot')), 300)
      },
    })
    this.addCommand({
      id: 'retro-note',
      name: t('이번 주 회고 노트 쓰기'),
      callback: async () => {
        const p = await writeRetroNote(this.app, this.settings.folder, this.store, Date.now())
        const f = this.app.vault.getAbstractFileByPath(p)
        if (f instanceof TFile) await this.app.workspace.getLeaf('tab').openFile(f)
      },
    })
    this.addSettingTab(new FlowSettingTab(this.app, this))
  }

  applyLang() {
    const pref = this.settings.language
    if (pref !== 'auto') return setLang(pref)
    const fromApi = (obsidian as unknown as { getLanguage?: () => string }).getLanguage?.()
    setLang(detectLang(fromApi ?? window.localStorage.getItem('language') ?? 'en'))
  }

  async changeLanguage(pref: LangPref) {
    this.settings.language = pref
    await this.saveData(this.settings)
    this.applyLang()
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW)) if (leaf.view instanceof FlowView) leaf.view.mount()
  }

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

  async openView(view: 'board' | 'review' | 'metrics') {
    await this.openBoard()
    window.setTimeout(() => this.host.events.dispatchEvent(new CustomEvent('navigate', { detail: view })), 60)
  }

  async changeFolder(folder: string) {
    await this.repo.flush()
    this.settings.folder = normalizePath(folder.trim() || DEFAULTS.folder)
    await this.saveData(this.settings)
    new Notice(t('폴더를 바꿨어요. Obsidian을 다시 열면 새 폴더의 flow.json을 써요.'))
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
    this.contentEl.addClass('flow-view-content')
    this.mount()
    this.registerDomEvent(this.contentEl, 'mouseover', (e) => e.stopPropagation())
    this.registerDomEvent(
      window,
      'keydown',
      (e) => {
        if (e.key === 'Escape' && this.app.workspace.getActiveViewOfType(FlowView) === this) e.preventDefault()
      },
      { capture: true },
    )
  }
  mount() {
    this.root?.unmount()
    this.contentEl.empty()
    this.root = createRoot(this.contentEl)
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
    const setting = (this.app as App & { setting?: { openTabById?: (id: string) => unknown } }).setting
    if (setting?.openTabById) {
      const bar = containerEl.createDiv({ cls: 'setting-page-titlebar flow-settings-bar' })
      const back = bar.createDiv({ cls: 'clickable-icon setting-page-back-button', attr: { 'aria-label': t('커뮤니티 플러그인으로') } })
      setIcon(back, 'chevron-left')
      back.addEventListener('click', () => setting.openTabById?.('community-plugins'))
      bar.createDiv({ cls: 'setting-page-title', text: 'TaskCrafting' })
    }
    new Setting(containerEl)
      .setName(t('언어'))
      .addDropdown((d) =>
        d
          .addOptions({ auto: t('Obsidian 설정 따르기'), ko: '한국어', en: 'English' })
          .setValue(this.plugin.settings.language)
          .onChange(async (v) => {
            await this.plugin.changeLanguage(v as LangPref)
            this.hide()
            this.display()
          }),
      )
    new Setting(containerEl)
      .setName(t('데이터 폴더'))
      .setDesc(t('규칙과 모든 기록이 이 폴더의 flow.json 한 파일에 저장돼요. 카드 노트는 cards/, 회고 노트는 reviews/ 아래에 만들어져요.'))
      .addText((x) =>
        x.setValue(this.plugin.settings.folder).onChange(async (v) => {
          if (v.trim()) await this.plugin.changeFolder(v)
        }),
      )
    new Setting(containerEl)
      .setName(t('회고 노트 자동으로 쓰기'))
      .setDesc(t('회고에서 "다음 주에 바꿀 것"을 붙여 두면 그 주 회고가 reviews/YYYY-Www.md 노트로 남아요.'))
      .addToggle((x) =>
        x.setValue(this.plugin.settings.retroNotes).onChange(async (v) => {
          this.plugin.settings.retroNotes = v
          await this.plugin.saveData(this.plugin.settings)
        }),
      )
    new Setting(containerEl).setName(t('알림')).setHeading()
    const toggleNotify = (key: 'notifyStuck' | 'notifyRetro') => async (v: boolean) => {
      if (v && !(await askPermission())) {
        new Notice(t('알림 권한이 없어요. 시스템 설정에서 Obsidian 알림을 허용해 주세요.'))
        this.display()
        return
      }
      this.plugin.settings[key] = v
      await this.plugin.saveData(this.plugin.settings)
    }
    new Setting(containerEl)
      .setName(t('오래 멈춘 일'))
      .setDesc(t('대기 칸에 {n}일 넘게 있는 카드를 업무 시간에 하루 한 번 알려요.', { n: this.plugin.store.get().config.rules.remindAfterDays }))
      .addToggle((x) => x.setValue(this.plugin.settings.notifyStuck).onChange(toggleNotify('notifyStuck')))
    new Setting(containerEl)
      .setName(t('하루 마감 회고'))
      .setDesc(t('업무 시간이 끝날 즈음, 오늘 회고를 아직 안 남겼으면 알려요.'))
      .addToggle((x) => x.setValue(this.plugin.settings.notifyRetro).onChange(toggleNotify('notifyRetro')))
    new Setting(containerEl)
      .setName(t('테스트 알림'))
      .setDesc(t('지금 알림을 하나 보내 봐요. 알림이 안 보이면 시스템 설정에서 Obsidian 알림을 허용해 주세요.'))
      .addButton((b) =>
        b.setButtonText(t('보내기')).onClick(() => {
          const via = send('TaskCrafting', t('알림이 잘 와요.'), () => {})
          new Notice(t('보낸 방법: {via} ({state})', { via, state: permissionState() }), 8000)
        }),
      )
    new Setting(containerEl).setName(t('내 규칙')).setHeading()
    const host = containerEl.createDiv({ cls: 'flow-settings' })
    const api: AppApi = {
      store: this.plugin.store,
      host: this.plugin.host,
      toast: (m) => new Notice(m),
      ask: async () => null,
      askHoldNote: async () => null,
      askOver: async () => null,
      selectedCard: null,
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
