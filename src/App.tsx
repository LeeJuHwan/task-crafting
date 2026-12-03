import { IconCamera, IconSearch } from '@tabler/icons-react'
import { copyImage, snapshotPng } from './ui/snapshot'
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { motion } from 'motion/react'
import { idsByMeaning } from './domain/metrics'
import { BoardStore, useBoard } from './store/boardStore'
import type { Host } from './host'
import { useActions } from './ui/actions'
import { Board } from './ui/Board'
import { CardPanel } from './ui/CardPanel'
import { SparkleBurst } from '@/components/ui/sparkles'
import { AppCtx, useApp, type AppApi, type AskOptions, type HoldNote, type OverChoice, type OverOptions } from './ui/context'
import { AskModal, CaptureModal, ConfirmModal, HelpModal, HoldNoteModal, OverModal } from './ui/Modals'
import { Review } from './ui/Review'
import { RulesView } from './ui/RulesView'
import { SearchModal } from './ui/Search'
import { isEn, monthDay, t, weekday } from './i18n'

const FULL_WD_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

type View = 'board' | 'review' | 'metrics' | 'rules'
const VIEWS: View[] = ['board', 'review', 'metrics', 'rules']
const viewFromHash = (): View => (location.hash === '#rules' ? 'rules' : location.hash === '#review' ? 'review' : location.hash === '#metrics' ? 'metrics' : 'board')

export default function App({ store, host }: { store: BoardStore; host: Host }) {
  const snap = useBoard(store)
  const rootRef = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>(() => (host.useHash ? viewFromHash() : 'board'))
  const [selected, setSelected] = useState<string | null>(null)
  const [ask, setAsk] = useState<{ opts: AskOptions; resolve: (v: string | null) => void } | null>(null)
  const [holdQ, setHoldQ] = useState<{ suggestions: string[]; initial: HoldNote; resolve: (v: HoldNote | null) => void } | null>(null)
  const [overQ, setOverQ] = useState<{ opts: OverOptions; resolve: (v: OverChoice | null) => void } | null>(null)
  const [capture, setCapture] = useState(false)
  const [help, setHelp] = useState(false)
  const [search, setSearch] = useState(false)
  const [toastMsg, setToastMsg] = useState<{ text: string; action?: { label: string; run: () => void } } | null>(null)
  const [confirmQ, setConfirmQ] = useState<{ o: { title: string; body: string; ok: string; danger?: boolean }; resolve: (v: boolean) => void } | null>(null)
  const [shaking, setShaking] = useState(false)
  const toastTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    void store.init()
    if (!host.useHash) return
    const onHash = () => {
      setView(viewFromHash())
      setSelected(null)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [store, host])

  const go = useCallback(
    (v: View) => {
      if (host.useHash) location.hash = '#' + v
      else {
        setView(v)
        setSelected(null)
      }
    },
    [host],
  )

  const onLinkClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (host.useHash) return
    const a = (e.target as HTMLElement).closest('a[href^="#"]')
    const v = a?.getAttribute('href')?.slice(1) as View | undefined
    if (a && v && VIEWS.includes(v)) {
      e.preventDefault()
      go(v)
    }
  }

  useEffect(() => {
    const on = () => {
      go('board')
      setCapture(true)
    }
    const onNav = (e: Event) => {
      const v = (e as CustomEvent<View>).detail
      if (VIEWS.includes(v)) go(v)
    }
    const onSearch = () => setSearch(true)
    host.events.addEventListener('capture', on)
    host.events.addEventListener('navigate', onNav)
    host.events.addEventListener('search', onSearch)
    return () => {
      host.events.removeEventListener('capture', on)
      host.events.removeEventListener('navigate', onNav)
      host.events.removeEventListener('search', onSearch)
    }
  }, [host, go])

  const toast = useCallback((m: string, action?: { label: string; run: () => void }) => {
    setToastMsg({ text: m, action })
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToastMsg(null), action ? 6000 : 2400)
  }, [])

  const snapshot = useCallback(async () => {
    const el = rootRef.current?.querySelector<HTMLElement>('.shell')
    if (!el) return
    try {
      const blob = await snapshotPng(el, { skipFonts: host.kind === 'obsidian' })
      if (!blob) throw new Error('empty')
      const copied = await copyImage(blob)
      const d = new Date()
      const pad = (n: number) => String(n).padStart(2, '0')
      const name = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}${pad(d.getMinutes())} ${t(TABS.find((x) => x.key === view)?.label ?? '내 규칙')}`
      if (host.saveImage) {
        const path = await host.saveImage(blob, name)
        toast(copied ? t('캡처를 저장하고 클립보드에 복사했어요') : t('캡처를 저장했어요'), host.openLink ? { label: t('열기'), run: () => host.openLink?.(path) } : undefined)
      } else {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = `${name}.png`
        a.click()
        window.setTimeout(() => URL.revokeObjectURL(a.href), 2000)
        toast(copied ? t('캡처를 내려받고 클립보드에 복사했어요') : t('캡처를 내려받았어요'))
      }
    } catch {
      toast(t('캡처하지 못했어요'))
    }
  }, [host, toast, view])

  useEffect(() => {
    const onSnap = () => void snapshot()
    host.events.addEventListener('snapshot', onSnap)
    return () => host.events.removeEventListener('snapshot', onSnap)
  }, [host, snapshot])

  const openCard = useCallback((id: string | null) => {
    setSelected((prev) => {
      if (id == null && prev) window.requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-card="${prev}"]`)?.focus())
      return id
    })
  }, [])

  useEffect(() => {
    const on = (e: Event) => {
      const id = (e as CustomEvent<string>).detail
      if (!store.get().state.cards[id]) return
      go('board')
      openCard(id)
    }
    host.events.addEventListener('open-card', on)
    return () => host.events.removeEventListener('open-card', on)
  }, [host, store, go, openCard])

  const api: AppApi = useMemo(
    () => ({
      store,
      host,
      toast,
      ask: (opts) => new Promise((resolve) => setAsk({ opts, resolve })),
      askOver: (opts) => new Promise((resolve) => setOverQ({ opts, resolve })),
      askHoldNote: (suggestions, initial) => new Promise((resolve) => setHoldQ({ suggestions, initial, resolve })),
      confirm: (o) => new Promise((resolve) => setConfirmQ({ o, resolve })),
      openCard,
      selectedCard: selected,
      shakeActive: () => {
        setShaking(true)
        window.setTimeout(() => setShaking(false), 400)
      },
    }),
    [store, host, toast, openCard, selected],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      const modal = ask || holdQ || overQ || capture || help || confirmQ || search
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K' || e.key === 'ㅏ')) {
        if (modal) return
        e.preventDefault()
        setSearch(true)
        return
      }
      if (t.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(t.tagName) || modal) return
      if (e.key === 'Escape' && selected) openCard(null)
      if (e.key === '?') {
        e.preventDefault()
        setHelp(true)
      }
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        setSearch(true)
      }
      if ((e.key === 'n' || e.key === 'N' || e.key === 'ㅜ') && view === 'board') {
        e.preventDefault()
        setCapture(true)
      }
    }
    const target: EventTarget | null = host.kind === 'obsidian' ? rootRef.current : window
    target?.addEventListener('keydown', onKey as EventListener)
    return () => target?.removeEventListener('keydown', onKey as EventListener)
  }, [ask, holdQ, overQ, capture, view, selected, openCard, help, confirmQ, host, search])

  useEffect(() => {
    const on = () => setHelp(true)
    window.addEventListener('flow:help', on)
    return () => window.removeEventListener('flow:help', on)
  }, [])

  if (!snap.ready) return null
  const hasActive = idsByMeaning(snap.state, snap.config, 'active').length > 0

  return (
    <AppCtx.Provider value={api}>
      <div className={`flow ${host.kind === 'obsidian' ? 'is-obsidian' : ''}`} ref={rootRef} tabIndex={-1} onClick={onLinkClick}>
      <div className="shell">
        <TopBar view={view} onWrite={() => (view === 'board' ? setCapture(true) : go('board'))} />
        <main className={`main ${selected && view !== 'rules' ? 'with-panel' : ''}`}>
          {view === 'board' ? <Board selected={selected} shaking={shaking} /> : view === 'review' ? <Review mode="retro" /> : view === 'metrics' ? <Review mode="metrics" /> : <RulesView />}
        </main>
      </div>

      {selected && view !== 'rules' && <CardPanel id={selected} />}
      {capture && <CaptureHost onClose={() => setCapture(false)} defaultMarks={hasActive ? snap.config.marks.filter((m) => m.meaning === 'unplanned').map((m) => m.id).slice(0, 1) : []} />}
      {ask && (
        <AskModal
          opts={ask.opts}
          onDone={(v) => {
            ask.resolve(v)
            setAsk(null)
          }}
        />
      )}
      {overQ && (
        <OverModal
          opts={overQ.opts}
          onDone={(v) => {
            overQ.resolve(v)
            setOverQ(null)
          }}
        />
      )}
      {holdQ && (
        <HoldNoteModal
          suggestions={holdQ.suggestions}
          initial={holdQ.initial}
          onDone={(v) => {
            holdQ.resolve(v)
            setHoldQ(null)
          }}
        />
      )}
      {help && <HelpModal onClose={() => setHelp(false)} />}
      {search && (
        <SearchModal
          onClose={() => setSearch(false)}
          onPick={(id) => {
            if (view !== 'rules') return openCard(id)
            if (host.useHash) window.addEventListener('hashchange', () => openCard(id), { once: true })
            go('board')
            if (!host.useHash) openCard(id)
          }}
        />
      )}
      {confirmQ && (
        <ConfirmModal
          {...confirmQ.o}
          onDone={(v) => {
            confirmQ.resolve(v)
            setConfirmQ(null)
          }}
        />
      )}
      <SparkleBurst />
      <div className={`toast ${toastMsg ? 'show' : ''}`} role="status" aria-live="polite">
        {toastMsg?.text}
        {toastMsg?.action && (
          <button
            type="button"
            className="toast-act"
            onClick={() => {
              toastMsg.action!.run()
              setToastMsg(null)
            }}
          >
            {toastMsg.action.label}
          </button>
        )}
      </div>
      </div>
    </AppCtx.Provider>
  )
}

const TABS: { key: View; label: string }[] = [
  { key: 'board', label: '보드' },
  { key: 'review', label: '회고' },
  { key: 'metrics', label: '지표' },
]

function TopBar({ view, onWrite }: { view: View; onWrite: () => void }) {
  const { store, host } = useApp()
  const { config } = useBoard(store)
  const d = new Date()
  return (
    <header className="topbar">
      <a className="brand" href="#board" aria-label={t('TaskCrafting, 보드로 가기')}>
        <span className="mark" aria-hidden="true" />
        <span className="brand-t">TaskCrafting</span>
      </a>
      <nav className="tabs" aria-label={t('화면')}>
        {TABS.map((tab) => (
          <a key={tab.key} href={`#${tab.key}`} aria-current={view === tab.key ? 'page' : undefined}>
            {view === tab.key && <motion.span layoutId="tab-pill" className="tab-pill" transition={{ type: 'spring', bounce: 0.2, duration: 0.5 }} />}
            <span className="tab-t">{t(tab.label)}</span>
          </a>
        ))}
      </nav>
      <span className="date">
        {isEn() ? `${FULL_WD_EN[d.getDay()]}, ${monthDay(d)}` : `${monthDay(d)} ${weekday(d.getDay())}요일`}
      </span>
      <span className="sp" />
      <button type="button" className="snap-btn no-snap" aria-label={t('할 일 찾기')} title={t('할 일 찾기 (/, ⌘K)')} onClick={() => host.events.dispatchEvent(new Event('search'))}>
        <IconSearch size={17} stroke={1.8} />
      </button>
      <button type="button" className="snap-btn no-snap" aria-label={t('화면 캡처')} title={t('화면 캡처')} onClick={() => host.events.dispatchEvent(new Event('snapshot'))}>
        <IconCamera size={17} stroke={1.8} />
      </button>
      <button type="button" className="write-plain" onClick={onWrite}>
        {t('작성하기')} <kbd>N</kbd>
      </button>
      {host.kind === 'web' && <ProfileMenu current={view} limit={config.rules.wipLimit} expanded={false} />}
    </header>
  )
}

function ProfileMenu({ current, limit, expanded }: { current: View; limit: number; expanded: boolean }) {
  const { toast, confirm, store } = useApp()
  const fileRef = useRef<HTMLInputElement>(null)
  const dlRef = useRef<HTMLAnchorElement>(null)
  const importFile = async (f: File) => {
    const ok = await confirm({ title: t('백업을 불러올까요?'), body: t('지금 보드의 기록이 ‘{name}’의 내용으로 바뀌어요. 지금 상태가 필요하면 먼저 백업을 내보내세요.', { name: f.name }), ok: t('불러오기'), danger: true })
    if (!ok) return
    try {
      await store.importData(JSON.parse(await f.text()))
      toast(t('백업을 불러왔어요'))
    } catch (err) {
      toast(err instanceof Error && err.message.includes('백업') ? err.message : t('파일을 읽지 못했어요. TaskCrafting에서 내보낸 JSON 파일인지 확인해 주세요'))
    }
  }
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    wrap.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    const onDown = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        btn.current?.focus()
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div className="me" ref={wrap}>
      {open && (
        <div className="menu" role="menu" aria-label={t('내 설정')}>
          <a role="menuitem" href="#rules" aria-current={current === 'rules' ? 'page' : undefined} onClick={() => setOpen(false)}>
            {t('내 규칙')}
            <small>{t('상태, 레인, 스티키 색, 표시, 한도')}</small>
          </a>
          <a
            role="menuitem"
            href="#"
            onClick={(e) => {
              e.preventDefault()
              setOpen(false)
              const blob = new Blob([JSON.stringify(store.exportData(), null, 2)], { type: 'application/json' })
              const a = dlRef.current
              if (!a) return
              const d = new Date()
              a.href = URL.createObjectURL(blob)
              a.download = `flow-backup-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.json`
              a.click()
              URL.revokeObjectURL(a.href)
              toast(t('백업 파일을 내려받았어요'))
            }}
          >
            {t('백업 내보내기')}
            <small>{t('모든 기록과 규칙을 파일 하나로')}</small>
          </a>
          <a
            role="menuitem"
            href="#"
            onClick={(e) => {
              e.preventDefault()
              fileRef.current?.click()
            }}
          >
            {t('백업 불러오기')}
            <small>{t('지금 보드를 백업 파일로 바꿔요')}</small>
          </a>
          <a
            role="menuitem"
            href="#"
            onClick={(e) => {
              e.preventDefault()
              setOpen(false)
              window.dispatchEvent(new CustomEvent('flow:help'))
            }}
          >
            {t('단축키 보기')}
            <small>?</small>
          </a>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              setOpen(false)
              if (f) void importFile(f)
            }}
          />
          <a ref={dlRef} hidden aria-hidden="true" />
        </div>
      )}
      <button ref={btn} className="me-btn" type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="av" aria-hidden="true">{t('나')}</span>
        {expanded && (
          <span>
            <span className="n">{t('내 보드')}</span>
            <span className="s">{t('진행 한도 {n}, 이 브라우저에 저장', { n: limit })}</span>
          </span>
        )}
      </button>
    </div>
  )
}

function CaptureHost({ defaultMarks, onClose }: { defaultMarks: string[]; onClose: () => void }) {
  const { create } = useActions()
  const { store, host } = useApp()
  const { config } = useBoard(store)
  return (
    <CaptureModal
      colors={config.colors}
      marks={config.marks}
      priorities={config.priorities}
      lanes={config.lanes.filter((l) => !l.archived)}
      defaultLane={host.prefs.get('flow:lane')}
      defaultMarks={defaultMarks}
      onClose={onClose}
      onSubmit={(titles, colorId, marks, startNow, priorityId, laneId) => {
        onClose()
        host.prefs.set('flow:lane', laneId ?? '')
        void create(titles, colorId, marks, startNow, priorityId, laneId)
      }}
    />
  )
}
