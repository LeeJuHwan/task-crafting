import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  closestCorners,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DroppableContainer,
  type KeyboardCoordinateGetter,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { expediteIds, meaningOf, parentIds, thieves, wipIds, type ThiefKey } from '../domain/metrics'
import { ALL, groupOfLane, scoped, validScope } from '../domain/scope'
import { daysSince, fmtDate, weekStart } from '../domain/time'
import { PAPER, type Card, type Mark, type Meaning, type Status, type StickyColor } from '../domain/types'
import { childProgress, colorOf, dependents, overdue, pendingAfter } from '../domain/marks'
import { useBoard } from '../store/boardStore'
import { useActions } from './actions'
import { moveById } from '../domain/order'
import { DoneCheck } from './Badges'
import { ruleSteps } from '../domain/rules'
import { useApp } from './context'
import { Sticky, StickyView, WritingSticky, type StickyInfo } from './Sticky'
import { Dialog } from './Modals'
import { motion } from 'motion/react'
import { IconAlertTriangle, IconArrowsSort, IconBolt, IconEye, IconEyeOff, IconHourglass, IconLink, IconStack2 } from '@tabler/icons-react'
import { t } from '../i18n'

interface Draft {
  statusId: string
  laneId: string | null
  colorId: string | null
  marks: string[]
}

const WAIT_MINI_AFTER = 3
const BACKLOG_SHOWN = 8
/**
 * How many stickies a board cell shows before the rest wait behind "+N more".
 * The queue is ordered by priority, so only its tail (the least urgent) is held back; nothing is hidden by age.
 * Mini stickies (waiting, done) are small, so those cells hold more. Backlog keeps its own list above.
 */
const CELL_SHOWN: Partial<Record<Meaning, number>> = { queue: 12, active: 8, waiting: 24, done: 24 }
/** A cell folds only when at least this many more would be held back, so a cell just over the cap looks as before. */
const CELL_SLACK = 4

const THIEF_ICON: Record<ThiefKey, typeof IconStack2> = { wip: IconStack2, unplanned: IconBolt, waiting: IconLink, neglected: IconHourglass, priority: IconArrowsSort }

type Load = 'warn' | 'risk' | 'overload'
const LOAD_LABEL: Record<Load, string> = { warn: '부하 주의', risk: '부하 위험', overload: '과부하' }
const loadLevel = (count: number, lim: number): Load => (count >= lim * 2 ? 'overload' : count - lim >= 2 ? 'risk' : 'warn')

const isLaneDrag = (id: unknown) => String(id).startsWith('lane:')
const isLaneDrop = (id: unknown) => String(id).startsWith('laneband:')

/** Lanes drop only onto another lane's band in the same group; stickies never see lane bands. */
const collideAll: CollisionDetection = (args) => {
  if (isLaneDrag(args.active.id)) {
    const group: unknown = args.active.data.current?.group
    const bands = args.droppableContainers.filter((c) => isLaneDrop(c.id) && c.data.current?.group === group)
    // Lanes fold when the drag starts, so the grip moves away from the pointer: aim by the pointer, not by the grip.
    if (!args.pointerCoordinates) return closestCenter({ ...args, droppableContainers: bands })
    const y = args.pointerCoordinates.y
    let best: { c: DroppableContainer; d: number } | null = null
    for (const c of bands) {
      const r = args.droppableRects.get(c.id)
      if (!r) continue
      const d = Math.abs(r.top + r.height / 2 - y)
      if (!best || d < best.d) best = { c, d }
    }
    return best ? [{ id: best.c.id, data: { droppableContainer: best.c, value: best.d } }] : []
  }
  return collide({ ...args, droppableContainers: args.droppableContainers.filter((c) => !isLaneDrop(c.id)) })
}

/** ↑↓ jump a picked-up lane to the band above or below in its group; stickies keep the sortable keys. */
const keyCoords: KeyboardCoordinateGetter = (event, args) => {
  const { active, collisionRect, droppableRects, droppableContainers } = args.context
  if (!active || !isLaneDrag(active.id)) return sortableKeyboardCoordinates(event, args)
  if (!collisionRect || (event.code !== 'ArrowDown' && event.code !== 'ArrowUp')) return undefined
  event.preventDefault()
  const group: unknown = active.data.current?.group
  const tops = droppableContainers
    .getEnabled()
    .filter((c) => isLaneDrop(c.id) && c.data.current?.group === group)
    .map((c) => droppableRects.get(c.id)?.top)
    .filter((y): y is number => y != null)
    .sort((a, b) => a - b)
  const y = collisionRect.top
  const next = event.code === 'ArrowDown' ? tops.find((top) => top > y + 1) : [...tops].reverse().find((top) => top < y - 1)
  return next == null ? undefined : { x: collisionRect.left, y: next }
}

const collide: CollisionDetection = (args) => {
  if (!args.pointerCoordinates) return closestCorners(args)
  const hits = pointerWithin(args)
  const card = hits.find((h) => !String(h.id).startsWith('cell:'))
  if (card) return [card]
  if (hits.length) return hits.slice(0, 1)
  const { x, y } = args.pointerCoordinates
  let best: { c: DroppableContainer; d: number } | null = null
  for (const c of args.droppableContainers) {
    const r = args.droppableRects.get(c.id)
    if (!r || !String(c.id).startsWith('cell:') || x < r.left || x > r.right) continue
    const d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0
    if (!best || d < best.d) best = { c, d }
  }
  return best ? [{ id: best.c.id, data: { droppableContainer: best.c, value: best.d } }] : []
}

export function Board({ selected, shaking }: { selected: string | null; shaking: boolean }) {
  const { store, openCard } = useApp()
  const full = useBoard(store)
  const { move, writeInto, hold, tidy } = useActions()
  const [dragId, setDragId] = useState<string | null>(null)
  const laneChip = useRef<HTMLDivElement>(null)
  const laneFrom = useRef<{ x: number; y: number } | null>(null)
  const laneOff = useRef<{ x: number; y: number } | null>(null)
  /** Moves the floating lane chip with the pointer by style only, so the board does not re-render on every move. */
  const placeChip = (dx: number, dy: number) => {
    const el = laneChip.current
    const from = laneFrom.current
    if (!el || !from) return
    if (!laneOff.current) {
      // A transformed ancestor (Obsidian's view) makes `fixed` relative to it, so measure where 0,0 lands.
      const r = el.getBoundingClientRect()
      laneOff.current = { x: r.left, y: r.top }
    }
    el.style.setProperty('--lx', `${from.x + dx + 14 - laneOff.current.x}px`)
    el.style.setProperty('--ly', `${from.y + dy - 15 - laneOff.current.y}px`)
    el.classList.add('on')
  }
  const { prefs } = useApp().host
  const [scopePref, setScopePref] = useState(() => prefs.get('flow:scope'))
  const scope = validScope(full.config, scopePref)
  const pickScope = (v: string) => {
    prefs.set('flow:scope', v)
    setScopePref(v)
  }
  const { config, state, events } = scoped(full, scope)
  const groups = full.config.groups ?? []
  const [hiddenLanes, setHiddenLanes] = useState<string[]>(() => {
    try {
      const v: unknown = JSON.parse(prefs.get('flow:hidden-lanes') ?? '[]')
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
    } catch {
      return []
    }
  })
  const toggleLane = (id: string) =>
    setHiddenLanes((v) => {
      const next = v.includes(id) ? v.filter((x) => x !== id) : [...v, id]
      prefs.set('flow:hidden-lanes', JSON.stringify(next))
      return next
    })
  const [drawer, setDrawer] = useState(() => prefs.get('flow:backlog') === 'open')
  const toggleBacklog = () =>
    setDrawer((v) => {
      prefs.set('flow:backlog', v ? 'closed' : 'open')
      return !v
    })
  const [draft, setDraft] = useState<Draft | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const picked = selected
  const [focus, setFocus] = useState<ThiefKey | null>(null)
  const [backlogList, setBacklogList] = useState(false)
  const [openDone, setOpenDone] = useState<string[]>(() => {
    try {
      const v: unknown = JSON.parse(prefs.get('flow:done-open') ?? 'null')
      if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string')
    } catch {
      return []
    }
    return prefs.get('flow:done') === 'open' ? config.statuses.filter((s) => s.meaning === 'done').map((s) => s.id) : []
  })
  const [openCells, setOpenCells] = useState<string[]>(() => {
    try {
      const v: unknown = JSON.parse(prefs.get('flow:cells-open') ?? '[]')
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
    } catch {
      return []
    }
  })
  const toggleCell = (key: string) =>
    setOpenCells((v) => {
      const next = v.includes(key) ? v.filter((x) => x !== key) : [...v, key]
      prefs.set('flow:cells-open', JSON.stringify(next))
      return next
    })
  const isFolded = (st: Status) => st.meaning === 'done' && !openDone.includes(st.id)
  const toggleDone = (id: string) =>
    setOpenDone((v) => {
      const next = v.includes(id) ? v.filter((x) => x !== id) : [...v, id]
      prefs.set('flow:done-open', JSON.stringify(next))
      return next
    })
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keyCoords, keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] } }),
  )
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFocus(null)
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const now = Date.now()
  const ws = weekStart(now)
  const list = thieves(events, state, config, now).filter((t) => t.value !== '?')
  const focused = focus ? list.find((t) => t.key === focus) : null
  const parents = parentIds(state)
  const colIds = (sid: string) => (state.columns[sid] ?? []).filter((id) => !parents.has(id))
  const activeIds = wipIds(state, config)
  const openParents = [...parents].map((id) => state.cards[id]).filter((c) => c && meaningOf(config, c.statusId) !== 'done')
  const urgentIds = expediteIds(state, config)
  const urgentLimit = config.rules.expedite?.priorityId ? config.rules.expedite.limit : 0
  const firstActive = config.statuses.find((s) => s.meaning === 'active')?.id
  const main = config.statuses.filter((s) => s.meaning !== 'parked')
  const lanes = config.lanes.filter((l) => !l.archived)
  const archivedLanes = new Set(config.lanes.filter((l) => l.archived).map((l) => l.id))
  const laneKnown = new Set(lanes.map((l) => l.id))
  const strayIds = Object.values(state.cards).filter((c) => !parents.has(c.id) && (!c.laneId || !laneKnown.has(c.laneId)) && !(meaningOf(config, c.statusId) === 'done' && ((c.doneAt ?? 0) < weekStart(Date.now()) || archivedLanes.has(c.laneId ?? '')))).map((c) => c.id)
  const rows: { id: string | null; name: string }[] = lanes.length ? [...lanes, ...(strayIds.some((id) => main.some((m) => m.id === state.cards[id].statusId)) ? [{ id: null, name: t('레인 없음') }] : [])] : [{ id: null, name: '' }]
  const inRow = (ids: string[], row: string | null) => (lanes.length ? ids.filter((id) => (row == null ? !laneKnown.has(state.cards[id]?.laneId ?? '') : state.cards[id]?.laneId === row)) : ids)
  const parked = config.statuses.filter((s) => s.meaning === 'parked')
  const parkedIds = parked.flatMap((s) => colIds(s.id))
  const oldestOf = (sid: string) => colIds(sid).reduce((mx, id) => Math.max(mx, daysSince(state.cards[id].enteredAt, now)), 0)
  const queueName = config.statuses.find((s) => s.meaning === 'queue')?.name ?? t('할 일')
  const unplannedMark = config.marks.find((m) => m.meaning === 'unplanned')?.id
  const defaultMarks = activeIds.length && unplannedMark ? [unplannedMark] : []
  const infoOf = (id: string): StickyInfo => {
    const c = state.cards[id]
    return {
      bg: colorOf(c, config),
      marks: config.marks.filter((m) => c.marks.includes(m.id)),
      pending: pendingAfter(c, state, config).map((x) => x.title),
      dependents: dependents(c, state).length,
      parentTitle: c.parentId ? full.state.cards[c.parentId]?.title : undefined,
      priority: (() => {
        const i = config.priorities.findIndex((x) => x.id === c.priorityId)
        return i < 0 ? undefined : { name: config.priorities[i].name, level: i }
      })(),
      progress: childProgress(c, state, config),
      overdue: overdue(c, now),
    }
  }
  const pickedCard = picked ? state.cards[picked] : null
  const related = pickedCard
    ? new Set([
        pickedCard.id,
        ...pickedCard.after,
        ...dependents(pickedCard, state).map((c) => c.id),
        ...(pickedCard.parentId ? [pickedCard.parentId] : []),
        ...Object.values(state.cards).filter((c) => c.parentId === pickedCard.id).map((c) => c.id),
      ].filter((id) => state.cards[id]))
    : null
  const showRelated = !!related && related.size > 1

  const visible = (s: Status) => {
    const ids = colIds(s.id)
    return s.meaning === 'done' ? ids.filter((id) => (state.cards[id]?.doneAt ?? 0) >= ws && !archivedLanes.has(state.cards[id]?.laneId ?? '')) : ids
  }

  const laneDrag = dragId && isLaneDrag(dragId) ? dragId.slice(5) : null
  const laneName = (id: string) => full.config.lanes.find((l) => l.id === id)?.name || t('이름 없음')
  const moveLane = async (from: string, to: string) => {
    if (from === to || groupOfLane(full.config, from) !== groupOfLane(full.config, to)) return
    await store.setConfig({ ...full.config, lanes: moveById(full.config.lanes, from, to) })
  }

  function onEnd(e: DragEndEvent) {
    setDragId(null)
    const { active, over } = e
    if (!over) return
    const id = String(active.id)
    const overId = String(over.id)
    if (isLaneDrag(id)) {
      if (isLaneDrop(overId)) void moveLane(id.slice(5), overId.slice(9))
      return
    }
    if (overId.startsWith('cell:')) {
      const [, to, lane] = overId.split(':')
      const laneId = lanes.length ? (lane === '*' ? undefined : lane || null) : undefined
      void move(id, to, meaningOf(config, to) === 'done' ? undefined : state.columns[to]?.length, laneId)
      return
    }
    const target = state.cards[overId]
    if (!target || overId === id) return
    const to = target.statusId
    const col = state.columns[to]
    const card = state.cards[id]
    const laneId = lanes.length ? target.laneId : undefined
    if (card.statusId === to && meaningOf(config, to) === 'done' && laneId === card.laneId) return
    let index = col.indexOf(overId)
    if (card.statusId === to && col.indexOf(id) < index) index += 1
    void move(id, to, index, laneId)
  }

  const mainStart = parked.length ? (drawer ? parked.length : 1) : 0
  const stateOf = (st: Status) => {
    const lim = st.meaning === 'active' && st.limit == null ? config.rules.wipLimit : st.limit
    const count = st.meaning === 'active' ? activeIds.length : visible(st).length
    return lim == null ? '' : count > lim ? 'over' : count === lim ? 'full' : ''
  }
  const cols: { key: string; meaning: string; track: string; state: string }[] = [
    ...(parked.length ? (drawer ? parked.map((st) => ({ key: st.id, meaning: 'parked', track: 'minmax(200px, 0.8fr)', state: '' })) : [{ key: 'rail', meaning: 'rail', track: '52px', state: '' }]) : []),
    ...main.map((st) => ({
      key: st.id,
      meaning: isFolded(st) ? 'rail' : st.meaning,
      track: st.meaning === 'queue' ? 'minmax(360px, 2fr)' : isFolded(st) ? '64px' : 'minmax(200px, 1fr)',
      state: stateOf(st),
    })),
  ]
  const rowCount = 1 + (lanes.length ? rows.length * 2 : 1)

  const colProps = {
    statuses: config.statuses,
    selected,
    picked,
    now,
    dimOf: (id: string) => (showRelated ? !related.has(id) : !!focused && !focused.ids.has(id)),
    infoOf,
    colors: config.colors,
    allMarks: config.marks,
    draft,
    editing,
    remindAfterDays: config.rules.remindAfterDays,
    onPick: (id: string) => {
      setFocus(null)
      openCard(selected === id ? null : id)
    },
    onOpen: (id: string) => {
      openCard(id)
    },
    onMove: (id: string, to: string) => {
      void move(id, to)
    },
    onColor: (id: string, colorId: string | null) => store.dispatch({ type: 'edited', id, patch: { colorId } }),
    onShowBacklog: () => setBacklogList(true),
    openCells,
    onToggleCell: toggleCell,
    onInterrupt: (id: string) => void hold(id),
    onToggleMark: (id: string, markId: string) => {
      const c = state.cards[id]
      if (!c) return
      void store.dispatch({ type: 'edited', id, patch: { marks: c.marks.includes(markId) ? c.marks.filter((m) => m !== markId) : [...c.marks, markId] } })
    },
    onDraftCycle: () => {
      if (!draft) return
      const order = [null, ...config.colors.map((c) => c.id)]
      setDraft({ ...draft, colorId: order[(order.indexOf(draft.colorId) + 1) % order.length] })
    },
    onDraftDone: async (text: string | null) => {
      const dr = draft
      setDraft(null)
      if (!dr || text == null) return
      const placed = await writeInto(dr.statusId, text, dr.colorId, dr.marks, dr.laneId)
      if (placed && meaningOf(config, dr.statusId) === 'queue') setDraft(dr)
    },
    onStartDraft: (statusId: string, laneId: string | null) => {
      setEditing(null)
      setDraft({ statusId, laneId, colorId: draft?.colorId ?? null, marks: draft?.marks ?? defaultMarks })
    },
    onEdit: (id: string) => {
      setDraft(null)
      setEditing(id)
    },
    onEditDone: (id: string, title: string | null) => {
      setEditing(null)
      if (title && title !== state.cards[id]?.title) void store.dispatch({ type: 'edited', id, patch: { title } })
    },
  }

  return (
    <>
      <p id="dnd-help" className="sr">
        {t('스페이스로 집고 화살표로 옮긴 뒤 스페이스로 놓아요. Enter는 상세, F2는 제목 고치기예요.')}
      </p>

      {!lanes.length && openParents.length > 0 && (
        <div className="epic-row">
          <EpicChips parents={openParents} selected={selected} onOpen={(id) => {
            setFocus(null)
            openCard(selected === id ? null : id)
          }} />
        </div>
      )}

      <section className="thieves">
        {groups.length > 0 && (
          <span className="scope-tabs" role="tablist" aria-label={t('그룹')}>
            {[{ id: ALL, name: t('전체') }, ...groups].map((g) => (
              <button key={g.id} type="button" role="tab" aria-selected={scope === g.id} onClick={() => pickScope(g.id)}>
                {g.name}
              </button>
            ))}
          </span>
        )}
        {list.map((th) => {
          const Icon = THIEF_ICON[th.key]
          return (
            <button
              key={th.key}
              type="button"
              className={`thief ${th.level}`}
              aria-pressed={focus === th.key}
              onClick={() => {
                if (selected) openCard(null)
                setFocus((f) => (f === th.key ? null : th.key))
              }}
              title={t('{note}. 누르면 해당 스티키만 밝게 보여요', { note: th.note })}
            >
              <Icon size={15} stroke={2.2} aria-hidden="true" />
              {th.name}
              <b>{th.value}</b>
            </button>
          )
        })}
        {ruleSteps(config.rules.priorityRule).length > 0 && (
          <span className="prio">
            <span className="k">{t('우선순위')}</span>
            <ol>
              {ruleSteps(config.rules.priorityRule).map((x, i) => (
                <li key={i}>
                  <b>{i + 1}</b>
                  {x}
                </li>
              ))}
            </ol>
          </span>
        )}
      </section>
      {!showRelated && focused && (
        <p className="focus-note" role="status">
          {focused.name} {t('{n}장', { n: focused.ids.size })}
          <button type="button" onClick={() => setFocus(null)}>
            {t('모두 보기')}
          </button>
        </p>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={collideAll}
        onDragStart={(e) => {
          const ev = e.activatorEvent
          laneFrom.current = isLaneDrag(e.active.id) && ev && 'clientX' in ev ? { x: (ev as PointerEvent).clientX, y: (ev as PointerEvent).clientY } : null
          laneOff.current = null
          setDragId(String(e.active.id))
        }}
        onDragMove={(e) => {
          if (laneFrom.current) placeChip(e.delta.x, e.delta.y)
        }}
        onDragEnd={onEnd}
        onDragCancel={() => setDragId(null)}
        accessibility={{
          announcements: {
            onDragStart: ({ active }) => (isLaneDrag(active.id) ? t('{name} 레인을 집었어요. 위아래 화살표로 옮겨요.', { name: laneName(String(active.id).slice(5)) }) : t('스티키를 집었어요.')),
            onDragOver: ({ active, over }) => (isLaneDrag(active.id) && over ? t('{name} 레인 자리로 옮기는 중이에요.', { name: laneName(String(over.id).slice(9)) }) : over ? t('옮길 자리를 고르는 중이에요.') : t('놓을 곳이 없어요.')),
            onDragEnd: ({ active, over }) => (isLaneDrag(active.id) ? (over ? t('레인을 놓았어요.') : t('제자리로 돌아갔어요.')) : over ? t('스티키를 놓았어요.') : t('제자리로 돌아갔어요.')),
            onDragCancel: () => t('옮기기를 취소했어요.'),
          },
        }}
      >
        <div
          className={`surface ${lanes.length ? 'has-lanes' : ''} ${showRelated || focused ? 'focusing' : ''} ${laneDrag ? 'lane-dragging' : ''}`}
          style={{
            gridTemplateColumns: cols.map((c) => c.track).join(' '),
            gridTemplateRows: `repeat(${rowCount - 1}, auto) minmax(0, 1fr)`,
          }}
        >
          {cols.map((c, i) => (
            <div key={'tray' + c.key} className={`tray m-${c.meaning} ${c.state}`} style={{ gridColumn: i + 1, gridRow: '1 / -1' }} aria-hidden="true" />
          ))}
          {pickedCard && !dragId && <RelationLines card={pickedCard} />}

          {parked.length > 0 &&
            (drawer ? (
              parked.map((st, i) => (
                <div key={st.id} className="colhead m-parked" style={{ gridColumn: i + 1, gridRow: 1 }}>
                  <div className="row">
                    <span className="name">{st.name}</span>
                    <button type="button" className="n link" onClick={() => setBacklogList(true)} title={oldestOf(st.id) > 0 ? t('전체 보기, 가장 오래된 것 {n}일', { n: oldestOf(st.id) }) : t('전체 보기')}>
                      {t('{n}장', { n: colIds(st.id).length })}
                    </button>
                    <span className="hint" />
                    <button type="button" className="fold" onClick={toggleBacklog} aria-label={t('{name} 접기', { name: st.name })} title={t('접기')}>
                      ‹
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <Rail statusId={parked[0].id} name={parked.map((s) => s.name).join(', ')} count={parkedIds.length} onOpen={toggleBacklog} style={{ gridColumn: 1, gridRow: '1 / -1' }} />
            ))}

          {main.map((st, j) => {
            const col = mainStart + j + 1
            const n = visible(st).length
            const lim = st.meaning === 'active' && st.limit == null ? config.rules.wipLimit : st.limit
            const count = st.meaning === 'active' ? activeIds.length : n
            const over = lim != null && count > lim
            const full = lim != null && count === lim
            if (isFolded(st))
              return <DoneRail key={st.id} statusId={st.id} name={st.name} ids={visible(st)} colorOf={(id) => colorOf(state.cards[id], config)} onOpen={() => toggleDone(st.id)} style={{ gridColumn: col, gridRow: '1 / -1' }} />
            return (
              <div key={st.id} className={`colhead m-${st.meaning} ${over ? 'over' : full ? 'full' : ''}`} style={{ gridColumn: col, gridRow: 1 }}>
                <div className="row">
                  <span className="name">{st.name}</span>
                  <span className="n">{lim != null ? `${count}/${lim}` : st.meaning === 'done' ? t('이번 주 {n}', { n }) : n}</span>

                  {over && lim != null ? (
                    <button type="button" className={`load-risk lv-${loadLevel(count, lim)}`} onClick={() => void tidy(st.id, scope)} title={t('할 일로 돌릴 일 고르기')}>
                      <IconAlertTriangle size={13} stroke={2.4} aria-hidden="true" />
                      {t(LOAD_LABEL[loadLevel(count, lim)])} +{count - lim}
                    </button>
                  ) : (
                    <span className="hint" />
                  )}
                  {st.meaning === 'done' && (
                    <button type="button" className="fold" onClick={() => toggleDone(st.id)} aria-label={t('{name} 접기', { name: st.name })}>
                      ›
                    </button>
                  )}
                </div>
                {lim != null && (
                  <span className="meters">
                  <span className="meter" aria-hidden="true">
                    {Array.from({ length: Math.min(Math.max(lim, count), 12) }).map((_, i) => (
                      <i key={i} className={i < count ? (i >= lim ? 'x' : 'on') : ''} />
                    ))}
                  </span>
                  {st.meaning === 'active' && urgentLimit > 0 && (
                    <span className={`meter urgent ${urgentIds.length > urgentLimit ? 'over' : ''}`} role="img" aria-label={t('긴급 {n}/{max}', { n: urgentIds.length, max: urgentLimit })} title={t('긴급 {n}/{max}', { n: urgentIds.length, max: urgentLimit })}>
                      {Array.from({ length: Math.max(urgentLimit, urgentIds.length) }).map((_, i) => (
                        <i key={i} className={i < urgentIds.length ? (i >= urgentLimit ? 'x' : 'on') : ''} />
                      ))}
                    </span>
                  )}
                  </span>
                )}
              </div>
            )
          })}

          {rows.map((row, k) => {
            const bandRow = lanes.length ? 2 + k * 2 : 0
            const cellRow = lanes.length ? 3 + k * 2 : 2
            const laneTotal = main.reduce((n, st) => n + inRow(visible(st), row.id).length, 0) + (drawer ? parked.reduce((n, st) => n + inRow(colIds(st.id), row.id).length, 0) : 0)
            const slim = lanes.length > 0 && laneTotal === 0
            const hidden = !!laneDrag || (row.id != null && hiddenLanes.includes(row.id))
            const group = row.id != null ? groupOfLane(full.config, row.id) : null
            return (
              <Fragment key={row.id ?? 'none'}>
                {lanes.length > 0 && (
                  <LaneBand id={row.id} group={group} dragging={!!laneDrag} lifted={laneDrag === row.id} className={`lane-band ${row.id == null ? 'stray' : ''} ${slim ? 'slim' : ''} ${hidden ? 'is-hidden' : ''}`} style={{ gridColumn: `${drawer || !parked.length ? 1 : 2} / -1`, gridRow: bandRow }}>
                    <span className="lane-head">
                      {row.id != null && lanes.length > 1 && <LaneGrip id={row.id} name={row.name} group={group} />}
                      <span className="lane-name">{row.name}</span>
                      <small className="lane-n">{laneTotal}</small>
                      {row.id != null && !laneDrag && (
                        <button type="button" className="lane-eye" onClick={() => toggleLane(row.id as string)} aria-label={hidden ? t('{name} 보이기', { name: row.name }) : t('{name} 숨기기', { name: row.name })} title={hidden ? t('보이기') : t('숨기기')}>
                          {hidden ? <IconEyeOff size={14} stroke={2} /> : <IconEye size={14} stroke={2} />}
                        </button>
                      )}
                    </span>
                    {!hidden && <EpicChips parents={openParents.filter((p) => (row.id == null ? !laneKnown.has(p.laneId ?? '') : p.laneId === row.id))} selected={selected} onOpen={(id) => {
            setFocus(null)
            openCard(selected === id ? null : id)
          }} />}
                  </LaneBand>
                )}
                {!hidden && parked.length > 0 &&
                  drawer &&
                  parked.map((st, i) => (
                    <Cell
                      key={st.id + (row.id ?? '')}
                      style={{ gridColumn: i + 1, gridRow: cellRow }}
                      slim={slim}
                      status={st}
                      laneId={row.id}
                      hasLanes={lanes.length > 0}
                      ids={inRow(colIds(st.id), row.id)}
                      rankOf={() => undefined}
                      queueName={queueName}
                      {...colProps}
                    />
                  ))}
                {main.map((st, j) =>
                  hidden || isFolded(st) ? null : (
                    <Cell
                      key={st.id + (row.id ?? '')}
                      style={{ gridColumn: mainStart + j + 1, gridRow: cellRow }}
                      slim={slim}
                      status={st}
                      laneId={row.id}
                      hasLanes={lanes.length > 0}
                      ids={inRow(visible(st), row.id)}
                      rankOf={(id) => (st.meaning === 'queue' ? colIds(st.id).indexOf(id) + 1 : undefined)}
                      shaking={shaking && st.meaning === 'active'}
                      slots={st.id === firstActive && lanes.length === 0 ? Math.max(0, config.rules.wipLimit - activeIds.length) : 0}
                      queueName={queueName}
                      {...colProps}
                    />
                  ),
                )}
              </Fragment>
            )
          })}
        </div>

        {backlogList && (
          <Dialog onClose={() => setBacklogList(false)} labelledBy="bl-t" className="wide">
            <h3 id="bl-t">
              {parked.map((st) => st.name).join(', ')} {t('{n}장', { n: parkedIds.length })}
            </h3>
            <ul className="bl-list">
              {[...parkedIds]
                .sort((a, b) => state.cards[a].enteredAt - state.cards[b].enteredAt)
                .map((id) => {
                  const c = state.cards[id]
                  const queue = config.statuses.find((x) => x.meaning === 'queue')
                  return (
                    <li key={id}>
                      <span className="sw" style={{ background: colorOf(c, config) }} aria-hidden="true" />
                      <span className="t">{c.title}</span>
                      <span className="m">
                        {t('{date}부터, {n}일', { date: fmtDate(c.enteredAt), n: daysSince(c.enteredAt, now) })}
                      </span>
                      {queue && (
                        <button type="button" className="btn sm" onClick={() => void move(id, queue.id)}>
                          {t('{name}로', { name: queueName })}
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => {
                          setBacklogList(false)
                          openCard(id)
                        }}
                      >
                        {t('열기')}
                      </button>
                    </li>
                  )
                })}
            </ul>
            <div className="acts">
              <button className="btn pri" type="button" onClick={() => setBacklogList(false)}>
                {t('닫기')}
              </button>
            </div>
          </Dialog>
        )}

        {laneDrag && laneFrom.current && (
          <div ref={laneChip} className="lane-lift" aria-hidden="true">
            <span className="lane-head">
              <span className="lane-grip"><GripDots /></span>
              <span className="lane-name">{laneName(laneDrag)}</span>
            </span>
          </div>
        )}
        <DragOverlay>{dragId && state.cards[dragId] ? <motion.div className="lift" initial={{ rotate: 0, scale: 1 }} animate={{ rotate: 3, scale: 1.05 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}><StickyView card={state.cards[dragId]} info={infoOf(dragId)} compact={meaningOf(config, state.cards[dragId].statusId) === 'parked'} meaning={meaningOf(config, state.cards[dragId].statusId) ?? 'queue'} remindAfterDays={config.rules.remindAfterDays} now={now} overlay /></motion.div> : null}</DragOverlay>
      </DndContext>
    </>
  )
}

function GripDots() {
  return (
    <svg width="8" height="14" viewBox="0 0 8 14" aria-hidden="true">
      {[2.5, 7, 11.5].map((y) => (
        <g key={y}>
          <circle cx="2" cy={y} r="1.2" />
          <circle cx="6" cy={y} r="1.2" />
        </g>
      ))}
    </svg>
  )
}

/** The grip in a lane's title. Only the grip starts a lane drag, so stickies drag as before. */
function LaneGrip({ id, name, group }: { id: string; name: string; group: string | null }) {
  const { attributes, listeners, setNodeRef } = useDraggable({ id: 'lane:' + id, data: { group } })
  return (
    <button type="button" ref={setNodeRef} className="lane-grip" aria-label={t('{name} 레인 순서 바꾸기', { name: name || t('이름 없음') })} title={t('끌어서 레인 순서 바꾸기')} {...attributes} {...listeners}>
      <GripDots />
    </button>
  )
}

function LaneBand({ id, group, dragging, lifted, className, style, children }: { id: string | null; group: string | null; dragging: boolean; lifted: boolean; className: string; style: CSSProperties; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'laneband:' + (id ?? ''), data: { group }, disabled: !dragging || id == null })
  return (
    <div ref={setNodeRef} className={`${className} ${lifted ? 'lifted' : ''} ${isOver && !lifted ? 'lane-over' : ''}`} style={style}>
      {children}
    </div>
  )
}

function Cell(props: {
  style?: CSSProperties
  slim?: boolean
  status: Status
  laneId: string | null
  hasLanes: boolean
  statuses: Status[]
  ids: string[]
  rankOf: (id: string) => number | undefined
  shaking?: boolean
  slots?: number
  queueName: string
  selected: string | null
  picked: string | null
  now: number
  remindAfterDays: number
  dimOf: (id: string) => boolean
  infoOf: (id: string) => StickyInfo
  colors: StickyColor[]
  allMarks: Mark[]
  draft: Draft | null
  editing: string | null
  onPick: (id: string) => void
  onOpen: (id: string) => void
  onMove: (id: string, to: string) => void
  onColor: (id: string, colorId: string | null) => void
  onToggleMark: (id: string, markId: string) => void
  onInterrupt: (id: string) => void
  onDraftCycle: () => void
  onDraftDone: (text: string | null) => void
  onStartDraft: (statusId: string, laneId: string | null) => void
  onEdit: (id: string) => void
  onEditDone: (id: string, title: string | null) => void
  onShowBacklog: () => void
  openCells: string[]
  onToggleCell: (key: string) => void
}) {
  const { store } = useApp()
  const { state } = useBoard(store)
  const { status: s, ids } = props
  const { setNodeRef, isOver } = useDroppable({ id: `cell:${s.id}:${props.laneId ?? ''}` })
  const canWrite = s.meaning !== 'done'
  const cellKey = `${s.id}:${props.laneId ?? ''}`
  // Cards that arrive while the cell is on screen (dropped in, written, moved from the panel) stay in view even past the cap.
  const sig = ids.join(' ')
  const [seen, setSeen] = useState({ sig, ids })
  const [fresh, setFresh] = useState<string[]>([])
  if (seen.sig !== sig) {
    const before = new Set(seen.ids)
    const arrived = ids.filter((id) => !before.has(id))
    setSeen({ sig, ids })
    if (arrived.length) setFresh((f) => [...f.filter((id) => ids.includes(id)), ...arrived])
  }
  const cap = CELL_SHOWN[s.meaning]
  const foldable = cap != null && ids.length > cap + CELL_SLACK
  const folded = foldable && !props.openCells.includes(cellKey)
  const keep = new Set([props.selected, props.picked, props.editing, ...fresh])
  const shown = s.meaning === 'parked' ? ids.slice(0, BACKLOG_SHOWN) : folded ? ids.filter((id, i) => i < cap || keep.has(id)) : ids
  const held = ids.length - shown.length
  const writingHere = props.draft?.statusId === s.id && props.draft.laneId === props.laneId
  const mini = s.meaning === 'done' || (s.meaning === 'waiting' && ids.length > WAIT_MINI_AFTER)
  return (
    <section
      ref={setNodeRef}
      style={props.style}
      className={`cell m-${s.meaning} ${mini ? 'is-mini' : ''} ${isOver ? 'over' : ''} ${props.shaking ? 'shake' : ''} ${props.slim ? 'slim' : ''}`}
      aria-label={props.hasLanes ? `${s.name}` : s.name}
      onDoubleClick={(e) => {
        if (!canWrite || (e.target as HTMLElement).closest('[data-card], .sticky, button, textarea, .pickbar')) return
        props.onStartDraft(s.id, props.laneId)
      }}
    >
      <SortableContext items={shown} strategy={verticalListSortingStrategy}>
        <div className="grid">
          {shown.map((id) => {
            const c = state.cards[id]
            if (!c) return null
            return (
              <Sticky
                key={id}
                card={c}
                compact={s.meaning === 'parked'}
                mini={mini}
                info={props.infoOf(id)}
                colors={props.colors}
                allMarks={props.allMarks}
                meaning={s.meaning}
                rank={s.meaning === 'active' ? undefined : props.rankOf(id)}
                remindAfterDays={props.remindAfterDays}
                now={props.now}
                selected={props.selected === id}
                picked={props.picked === id}
                dim={props.dimOf(id)}
                statuses={props.statuses}
                onPick={() => props.onPick(id)}
                onOpen={() => props.onOpen(id)}
                onMove={(to) => props.onMove(id, to)}
                onColor={(cid) => props.onColor(id, cid)}
                onToggleMark={(mid) => props.onToggleMark(id, mid)}
                onInterrupt={() => props.onInterrupt(id)}
                editing={props.editing === id}
                onEdit={() => props.onEdit(id)}
                onEditDone={(v) => props.onEditDone(id, v)}
              />
            )
          })}
          {s.meaning === 'parked' && ids.length > BACKLOG_SHOWN && (
            <button type="button" className="more" onClick={props.onShowBacklog}>
              {t('+{n}장 더 보기', { n: ids.length - BACKLOG_SHOWN })}
            </button>
          )}
          {writingHere && props.draft && (
            <WritingSticky
              key={'draft' + ids.length}
              bg={props.colors.find((c) => c.id === props.draft!.colorId)?.color ?? PAPER}
              colorName={props.colors.find((c) => c.id === props.draft!.colorId)?.name}
              onCycle={props.colors.length ? props.onDraftCycle : undefined}
              label={t('{name}에 붙일 스티키', { name: s.name })}
              onSubmit={(v) => props.onDraftDone(v)}
              onCancel={() => props.onDraftDone(null)}
            />
          )}
          {!writingHere &&
            Array.from({ length: props.slots ?? 0 }).map((_, i) => (
              <div key={'slot' + i} className="slot" aria-hidden="true" />
            ))}
        </div>
      </SortableContext>
      {foldable && (
        <button type="button" className="more cell-more" aria-expanded={!folded} onClick={() => props.onToggleCell(cellKey)}>
          {folded ? t('+{n}장 더 보기', { n: held }) : t('{n}장만 보기', { n: cap })}
        </button>
      )}
      {canWrite && !writingHere && (
        <button type="button" className="add" onClick={() => props.onStartDraft(s.id, props.laneId)}>
          {t('+ 붙이기')}
        </button>
      )}
    </section>
  )
}

function Rail({ statusId, name, count, onOpen, style }: { statusId: string; name: string; count: number; onOpen: () => void; style?: CSSProperties }) {
  const { setNodeRef, isOver } = useDroppable({ id: `cell:${statusId}:*` })
  return (
    <button ref={setNodeRef} type="button" style={style} className={`rail ${isOver ? 'over' : ''}`} onClick={onOpen} aria-label={t('{name} {n}장, 펼치기', { name, n: count })} title={t('{name} 펼치기', { name })}>
      <span className="chev" aria-hidden="true">›</span>
      <span className="v">{name}</span>
      <span className="n">{count}</span>
    </button>
  )
}

function DoneRail({ statusId, name, ids, colorOf, onOpen, style }: { statusId: string; name: string; ids: string[]; colorOf: (id: string) => string; onOpen: () => void; style?: CSSProperties }) {
  const { setNodeRef, isOver } = useDroppable({ id: `cell:${statusId}:*` })
  return (
    <button ref={setNodeRef} type="button" style={style} className={`rail done ${isOver ? 'over' : ''}`} onClick={onOpen} aria-label={t('{name} 이번 주 {n}장, 펼치기', { name, n: ids.length })} title={t('{name} 펼치기', { name })}>
      <span className="chev" aria-hidden="true">‹</span>
      <span className="v">{name}</span>
      <span className="n">{ids.length}</span>
      <span className="chips">
        {ids.slice(0, 14).map((id) => (
          <i key={id} style={{ background: colorOf(id) }} />
        ))}
      </span>
    </button>
  )
}

function EpicChips({ parents, selected, onOpen }: { parents: Card[]; selected: string | null; onOpen: (id: string) => void }) {
  const { store } = useApp()
  const { state, config } = useBoard(store)
  const { move } = useActions()
  if (!parents.length) return null
  const done = config.statuses.find((s) => s.meaning === 'done')
  return (
    <span className="epics">
      {parents.map((p) => {
        const kids = Object.values(state.cards).filter((c) => c.parentId === p.id)
        const m = (c: Card) => meaningOf(config, c.statusId)
        const fin = kids.filter((k) => m(k) === 'done').length
        const all = kids.length > 0 && fin === kids.length
        return (
          <span key={p.id} className={`epic ${selected === p.id ? 'is-sel' : ''} ${all ? 'is-all' : ''}`}>
            <span className="epic-main" data-epic={p.id}>
              <button type="button" className="epic-sel" onClick={() => onOpen(p.id)} aria-label={t('{name} 하위 업무 보기', { name: p.title })}>
                <i className="epic-sw" style={{ background: colorOf(p, config) }} aria-hidden="true" />
              </button>
              <button type="button" className="epic-t" onClick={() => onOpen(p.id)}>
                {p.title}
              </button>
              <button type="button" className="epic-meta" onClick={() => onOpen(p.id)} tabIndex={-1} aria-hidden="true">
              <span className="epic-bar" aria-hidden="true">
                {kids.map((k) => (
                  <i key={k.id} className={`k-${m(k) ?? 'queue'}`} />
                ))}
              </span>
              <span className="epic-n">
                {fin}/{kids.length}
              </span>
              </button>
            </span>
            {all && done && (
              <button type="button" className="epic-done" onClick={() => void move(p.id, done.id)} aria-label={t('{name} 완료로 옮기기', { name: p.title })}>
                <DoneCheck /> {t('완료')}
              </button>
            )}
          </span>
        )
      })}
    </span>
  )
}

type Link = { from: string; to: string; kind: 'parent' | 'after' }

function RelationLines({ card }: { card: Card }) {
  const { store } = useApp()
  const { state, events } = useBoard(store)
  const [paths, setPaths] = useState<{ d: string; kind: Link['kind']; key: string }[]>([])
  const svgRef = useRef<SVGSVGElement>(null)
  const lastKey = useRef('')
  const links: Link[] = []
  const el = (id: string) => (document.querySelector(`[data-epic="${id}"]`) ? `[data-epic="${id}"]` : `[data-card="${id}"]`)
  if (card.parentId && state.cards[card.parentId]) links.push({ from: el(card.parentId), to: el(card.id), kind: 'parent' })
  Object.values(state.cards)
    .filter((c) => c.parentId === card.id)
    .forEach((k) => links.push({ from: el(card.id), to: el(k.id), kind: 'parent' }))
  card.after.filter((a) => state.cards[a]).forEach((a) => links.push({ from: el(a), to: el(card.id), kind: 'after' }))
  Object.values(state.cards)
    .filter((c) => c.after.includes(card.id))
    .forEach((d) => links.push({ from: el(card.id), to: el(d.id), kind: 'after' }))
  const sig = links.map((l) => l.from + l.to).join('|')
  const linksRef = useRef(links)
  linksRef.current = links
  useLayoutEffect(() => {
    let raf = 0
    const draw = () => {
      const out: { d: string; kind: Link['kind']; key: string }[] = []
      const host = svgRef.current?.parentElement
      if (!host) return
      // The svg sits inside the scrolling surface, so it scrolls with the cards: measure from the
      // surface's scroll origin, not its visible box, or the lines slide off by scrollLeft/scrollTop.
      const box = host.getBoundingClientRect()
      const ox = box.left + host.clientLeft - host.scrollLeft
      const oy = box.top + host.clientTop - host.scrollTop
      for (const l of linksRef.current) {
        const ra = document.querySelector(l.from)?.getBoundingClientRect()
        const rb = document.querySelector(l.to)?.getBoundingClientRect()
        if (!ra || !rb || !ra.width || !rb.width) continue
        const a = { l: ra.left - ox, r: ra.right - ox, t: ra.top - oy, b: ra.bottom - oy }
        const b = { l: rb.left - ox, r: rb.right - ox, t: rb.top - oy, b: rb.bottom - oy }
        let d: string
        if (b.t >= a.b - 4 || a.t >= b.b - 4) {
          const [p, q] = b.t >= a.b - 4 ? [a, b] : [b, a]
          const x1 = (p.l + p.r) / 2
          const x2 = (q.l + q.r) / 2
          const bend = Math.max(30, (q.t - p.b) / 2)
          d = `M${x1},${p.b} C${x1},${p.b + bend} ${x2},${q.t - bend} ${x2},${q.t}`
        } else {
          const [p, q] = a.r <= b.l ? [a, b] : [b, a]
          const y1 = (p.t + p.b) / 2
          const y2 = (q.t + q.b) / 2
          const bend = Math.max(30, (q.l - p.r) / 2)
          d = `M${p.r},${y1} C${p.r + bend},${y1} ${q.l - bend},${y2} ${q.l},${y2}`
        }
        out.push({ d, kind: l.kind, key: l.from + l.to })
      }
      const key = out.map((o) => o.d).join('|')
      if (key !== lastKey.current) {
        lastKey.current = key
        setPaths(out)
      }
    }
    let until = 0
    const loop = () => {
      draw()
      raf = performance.now() < until ? window.requestAnimationFrame(loop) : 0
    }
    const schedule = () => {
      until = performance.now() + 600
      if (!raf) raf = window.requestAnimationFrame(loop)
    }
    schedule()
    const box = svgRef.current?.parentElement
    const ro = box ? new ResizeObserver(schedule) : null
    if (box && ro) {
      ro.observe(box)
      box.querySelectorAll('.cell').forEach((c) => ro.observe(c))
    }
    // Folding a column only rewrites the surface's grid tracks: cards move without a resize or scroll.
    const mo = new MutationObserver(schedule)
    if (box) mo.observe(box, { attributes: true, attributeFilter: ['style'], childList: true })
    window.addEventListener('resize', schedule)
    window.addEventListener('scroll', schedule, true)
    window.addEventListener('transitionend', schedule, true)
    return () => {
      window.cancelAnimationFrame(raf)
      raf = 0
      ro?.disconnect()
      mo.disconnect()
      window.removeEventListener('transitionend', schedule, true)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('scroll', schedule, true)
    }
  }, [sig, events.length])
  return (
    <svg ref={svgRef} className="rel-lines" aria-hidden="true">
      {paths.map((p) => (
        <g key={p.key} className={`rel ${p.kind}`}>
          <path d={p.d} />
        </g>
      ))}
    </svg>
  )
}
