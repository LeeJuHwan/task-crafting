import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Fragment, useEffect, useState, type CSSProperties } from 'react'
import { idsByMeaning, meaningOf, thieves, type ThiefKey } from '../domain/metrics'
import { daysSince, fmtDate, weekStart } from '../domain/time'
import { PAPER, type Mark, type Status, type StickyColor } from '../domain/types'
import { childProgress, colorOf, dependents, overdue, pendingAfter } from '../domain/marks'
import { useBoard } from '../store/boardStore'
import { useActions } from './actions'
import { useApp } from './context'
import { Sticky, StickyView, WritingSticky, type StickyInfo } from './Sticky'
import { Dialog } from './Modals'
import { motion } from 'motion/react'

interface Draft {
  statusId: string
  laneId: string | null
  colorId: string | null
  marks: string[]
}

const BACKLOG_SHOWN = 8

export function Board({ selected, shaking, onWrite }: { selected: string | null; shaking: boolean; onWrite: () => void }) {
  const { store, openCard, toast } = useApp()
  const { config, state, events } = useBoard(store)
  const { move, writeInto } = useActions()
  const [dragId, setDragId] = useState<string | null>(null)
  const [drawer, setDrawer] = useState(() => {
    try {
      return localStorage.getItem('flow:backlog') === 'open'
    } catch {
      return false
    }
  })
  const toggleBacklog = () =>
    setDrawer((v) => {
      try {
        localStorage.setItem('flow:backlog', v ? 'closed' : 'open')
      } catch {
        /* 저장 못 해도 이번에는 바뀐다 */
      }
      return !v
    })
  const [draft, setDraft] = useState<Draft | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  // 카드를 누르면 바로 상세가 열리고, 열린 카드와 이어진 스티키를 밝게 보여 준다
  const picked = selected
  const [focus, setFocus] = useState<ThiefKey | null>(null)
  const [backlogList, setBacklogList] = useState(false)
  const [doneOpen, setDoneOpen] = useState(() => {
    try {
      return localStorage.getItem('flow:done') === 'open'
    } catch {
      return false
    }
  })
  const toggleDone = () =>
    setDoneOpen((v) => {
      try {
        localStorage.setItem('flow:done', v ? 'closed' : 'open')
      } catch {
        /* 저장 못 해도 이번에는 바뀐다 */
      }
      return !v
    })
  const [guideHidden, setGuideHidden] = useState(() => {
    try {
      return localStorage.getItem('flow:guide') === 'hidden'
    } catch {
      return false
    }
  })
  const hideGuide = () => {
    setGuideHidden(true)
    try {
      localStorage.setItem('flow:guide', 'hidden')
    } catch {
      /* 저장 못 해도 이번에는 닫힌다 */
    }
  }
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // 손가락은 살짝 누르고 있어야 집혀서, 그냥 밀면 화면이 스크롤된다
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] } }),
  )
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFocus(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const now = Date.now()
  const ws = weekStart(now)
  // 계획에 없던 업무로 계산할 표시가 없으면 그 도둑은 셀 수 없으니 보여 주지 않는다
  const list = thieves(events, state, config, now).filter((t) => t.value !== '?')
  const focused = focus ? list.find((t) => t.key === focus) : null
  const activeIds = idsByMeaning(state, config, 'active')
  const firstActive = config.statuses.find((s) => s.meaning === 'active')?.id
  const main = config.statuses.filter((s) => s.meaning !== 'parked')
  const lanes = config.lanes
  const laneKnown = new Set(lanes.map((l) => l.id))
  const strayIds = Object.values(state.cards).filter((c) => !c.laneId || !laneKnown.has(c.laneId)).map((c) => c.id)
  const rows: { id: string | null; name: string }[] = lanes.length ? [...lanes, ...(strayIds.some((id) => main.some((m) => m.id === state.cards[id].statusId)) ? [{ id: null, name: '레인 없음' }] : [])] : [{ id: null, name: '' }]
  const inRow = (ids: string[], row: string | null) => (lanes.length ? ids.filter((id) => (row == null ? !laneKnown.has(state.cards[id]?.laneId ?? '') : state.cards[id]?.laneId === row)) : ids)
  const parked = config.statuses.filter((s) => s.meaning === 'parked')
  const parkedIds = parked.flatMap((s) => state.columns[s.id] ?? [])
  const oldestOf = (sid: string) => (state.columns[sid] ?? []).reduce((mx, id) => Math.max(mx, daysSince(state.cards[id].enteredAt, now)), 0)
  const queueName = config.statuses.find((s) => s.meaning === 'queue')?.name ?? '할 일'
  const unplannedMark = config.marks.find((m) => m.meaning === 'unplanned')?.id
  const defaultMarks = activeIds.length && unplannedMark ? [unplannedMark] : []
  const infoOf = (id: string): StickyInfo => {
    const c = state.cards[id]
    return {
      bg: colorOf(c, config),
      marks: config.marks.filter((m) => c.marks.includes(m.id)),
      pending: pendingAfter(c, state, config).map((x) => x.title),
      dependents: dependents(c, state).length,
      parentTitle: c.parentId ? state.cards[c.parentId]?.title : undefined,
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
        ...Object.values(state.cards).filter((c) => c.parentId === pickedCard.id || (pickedCard.parentId && c.parentId === pickedCard.parentId)).map((c) => c.id),
      ])
    : null
  const showRelated = !!related && related.size > 1

  const visible = (s: Status) => {
    const ids = state.columns[s.id] ?? []
    return s.meaning === 'done' ? ids.filter((id) => (state.cards[id]?.doneAt ?? 0) >= ws) : ids
  }

  function onEnd(e: DragEndEvent) {
    setDragId(null)
    const { active, over } = e
    if (!over) return
    const id = String(active.id)
    const overId = String(over.id)
    if (overId.startsWith('cell:')) {
      const [, to, lane] = overId.split(':')
      const laneId = lanes.length ? (lane === '*' ? undefined : lane || null) : undefined
      move(id, to, meaningOf(config, to) === 'done' ? undefined : state.columns[to]?.length, laneId)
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
    move(id, to, index, laneId)
  }

  // 보드의 세로 칸. 칸마다 트레이를 깔고, 그 위에 제목과 레인별 칸을 올린다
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
      meaning: st.meaning === 'done' && !doneOpen ? 'rail' : st.meaning,
      track: st.meaning === 'queue' ? 'minmax(360px, 2fr)' : st.meaning === 'done' ? (doneOpen ? 'minmax(200px, 1fr)' : '64px') : 'minmax(200px, 1fr)',
      state: stateOf(st),
    })),
  ]
  const rowCount = 1 + (lanes.length ? rows.length * 2 : 1)
  // 한도를 넘친 스티키: 먼저 들어온 순서로 한도만큼은 안쪽, 그 뒤로 들어온 것은 한도선 아래로 간다
  const overIds = new Set<string>()
  const activeByEntry = [...activeIds].sort((a, b) => state.cards[a].enteredAt - state.cards[b].enteredAt)
  activeByEntry.slice(config.rules.wipLimit).forEach((id) => overIds.add(id))
  main.forEach((st) => {
    if (st.limit == null || st.meaning === 'done') return
    ;(state.columns[st.id] ?? []).slice(st.limit).forEach((id) => overIds.add(id))
  })
  const limitLabel = (st: Status) => (st.meaning === 'active' && st.limit == null ? `진행 한도 ${config.rules.wipLimit}` : `칸 한도 ${st.limit}`)

  const colProps = {
    statuses: config.statuses,
    selected,
    picked,
    now,
    dimOf: (id: string) => (showRelated ? !related!.has(id) : !!focused && !focused.ids.has(id)),
    infoOf,
    colors: config.colors,
    allMarks: config.marks,
    draft,
    editing,
    remindAfterDays: config.rules.remindAfterDays,
    overIds,
    limitLabel,
    onPick: (id: string) => openCard(selected === id ? null : id),
    onOpen: (id: string) => {
      openCard(id)
    },
    onMove: (id: string, to: string) => {
      move(id, to)
    },
    onColor: (id: string, colorId: string | null) => store.dispatch({ type: 'edited', id, patch: { colorId } }),
    onShowBacklog: () => setBacklogList(true),
    onInterrupt: (id: string) => {
      store.dispatch({ type: 'interrupted', id })
      toast('다른 업무로 홀딩된 횟수를 하나 올렸어요')
    },
    onToggleMark: (id: string, markId: string) => {
      const c = state.cards[id]
      if (!c) return
      store.dispatch({ type: 'edited', id, patch: { marks: c.marks.includes(markId) ? c.marks.filter((m) => m !== markId) : [...c.marks, markId] } })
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
      if (title && title !== state.cards[id]?.title) store.dispatch({ type: 'edited', id, patch: { title } })
    },
  }

  return (
    <>
      <p id="dnd-help" className="sr">
        스페이스로 집고 화살표로 옮긴 뒤 스페이스로 놓아요. Enter는 상세, F2는 제목 고치기예요.
      </p>

      {events.length === 0 && !guideHidden && (
        <section className="guide" aria-labelledby="guide-t">
          <h2 id="guide-t">처음 쓰는 흐름 보드</h2>
          <ol>
            <li>
              <b>꺼내기.</b> 머릿속에 있는 일을 전부 적어요. 작성하기에 여러 줄을 붙여 넣으면 줄마다 스티키가 돼요.
            </li>
            <li>
              <b>나누기.</b> 지금 손대는 일만 진행 중으로 끌어요. 한도 {config.rules.wipLimit}개를 넘기면 이유를 물어요.
            </li>
            <li>
              <b>내 규칙 만들기.</b> 일의 종류는 스티키 색으로, 계획에 없던 업무와 막힘은 표시로, 일의 흐름은 가로 레인으로 나눠요.
            </li>
          </ol>
          <div className="acts">
            <button className="btn pri" type="button" onClick={onWrite}>
              작성하기
            </button>
            <a className="btn" href="#rules">
              내 규칙 열기
            </a>
            <button className="btn" type="button" onClick={hideGuide}>
              안내 닫기
            </button>
          </div>
        </section>
      )}

      <section className="thieves">
        {list.map((t) => (
          <button key={t.key} type="button" className={`thief ${t.level}`} aria-pressed={focus === t.key} onClick={() => setFocus((f) => (f === t.key ? null : t.key))} title={`${t.note}. 누르면 해당 스티키만 밝게 보여요`}>
            <i aria-hidden="true" />
            {t.name}
            <b>{t.value}</b>
          </button>
        ))}
        {config.rules.priorityRule?.trim() && (
          <span className="prio" title="내 규칙의 우선순위 규칙">
            <span className="k">우선순위</span> {config.rules.priorityRule.trim()}
          </span>
        )}
      </section>
      {showRelated && pickedCard && (
        <p className="focus-note" role="status">
          ‘{pickedCard.title}’과 이어진 스티키만 밝게 보여요. 선행 작업, 이 일을 기다리는 일, 같은 표제의 카드예요.
        </p>
      )}
      {!showRelated && focused && (
        <p className="focus-note" role="status">
          {focused.name}에 해당하는 스티키 {focused.ids.size}장만 밝게 보여요.
          <button type="button" onClick={() => setFocus(null)}>
            모두 보기
          </button>
        </p>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={(e) => {
          setDragId(String(e.active.id))
        }}
        onDragEnd={onEnd}
        onDragCancel={() => setDragId(null)}
        accessibility={{
          announcements: {
            onDragStart: () => '스티키를 집었어요.',
            onDragOver: ({ over }) => (over ? '옮길 자리를 고르는 중이에요.' : '놓을 곳이 없어요.'),
            onDragEnd: ({ over }) => (over ? '스티키를 놓았어요.' : '제자리로 돌아갔어요.'),
            onDragCancel: () => '옮기기를 취소했어요.',
          },
        }}
      >
        <div
          className={`surface ${lanes.length ? 'has-lanes' : ''} ${showRelated || focused ? 'focusing' : ''}`}
          style={{
            gridTemplateColumns: cols.map((c) => c.track).join(' '),
            gridTemplateRows: `repeat(${rowCount}, auto)`,
          }}
        >
          {cols.map((c, i) => (
            <div key={'tray' + c.key} className={`tray m-${c.meaning} ${c.state}`} style={{ gridColumn: i + 1, gridRow: '1 / -1' }} aria-hidden="true" />
          ))}

          {parked.length > 0 &&
            (drawer ? (
              parked.map((st, i) => (
                <div key={st.id} className="colhead m-parked" style={{ gridColumn: i + 1, gridRow: 1 }}>
                  <div className="row">
                    <span className="name">{st.name}</span>
                    <button type="button" className="n link" onClick={() => setBacklogList(true)} title="백로그 전체 보기">
                      {state.columns[st.id]?.length ?? 0}장
                    </button>
                    <span className="hint">{oldestOf(st.id) > 0 ? `가장 오래 ${oldestOf(st.id)}일` : ''}</span>
                    <button type="button" className="fold" onClick={toggleBacklog} aria-label={`${st.name} 접기`} title="접기">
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
            if (st.meaning === 'done' && !doneOpen)
              return <DoneRail key={st.id} statusId={st.id} name={st.name} ids={visible(st)} colorOf={(id) => colorOf(state.cards[id], config)} onOpen={toggleDone} style={{ gridColumn: col, gridRow: '1 / -1' }} />
            return (
              <div key={st.id} className={`colhead m-${st.meaning} ${over ? 'over' : full ? 'full' : ''}`} style={{ gridColumn: col, gridRow: 1 }}>
                <div className="row">
                  <span className="name">{st.name}</span>
                  <span className="n">{lim != null ? `${count}/${lim}` : st.meaning === 'done' ? `이번 주 ${n}` : n}</span>
                  <span className="hint">{over ? '한도 넘김' : full ? '꽉 참' : st.meaning === 'queue' ? '번호 순서대로 시작' : st.meaning === 'active' ? '위부터 끝내기' : ''}</span>
                  {st.meaning === 'done' && (
                    <button type="button" className="fold" onClick={toggleDone} aria-label={`${st.name} 접기`}>
                      ›
                    </button>
                  )}
                </div>
                {lim != null && (
                  <span className="meter" aria-hidden="true">
                    {Array.from({ length: Math.min(Math.max(lim, count), 12) }).map((_, i) => (
                      <i key={i} className={i < count ? (i >= lim ? 'x' : 'on') : ''} />
                    ))}
                  </span>
                )}
                {st.meaning === 'queue' && parked.length > 0 && (
                  <span className="commit" title="왼쪽 백로그는 아직 후보, 여기부터는 하기로 약속한 일이에요">
                    약속선 · 여기부터 하기로 한 일
                  </span>
                )}
              </div>
            )
          })}

          {rows.map((row, k) => {
            const bandRow = lanes.length ? 2 + k * 2 : 0
            const cellRow = lanes.length ? 3 + k * 2 : 2
            const laneTotal = main.reduce((n, st) => n + inRow(visible(st), row.id).length, 0) + (drawer ? parked.reduce((n, st) => n + inRow(state.columns[st.id] ?? [], row.id).length, 0) : 0)
            const slim = lanes.length > 0 && laneTotal === 0
            return (
              <Fragment key={row.id ?? 'none'}>
                {lanes.length > 0 && (
                  <div className={`lane-band ${row.id == null ? 'stray' : ''} ${slim ? 'slim' : ''}`} style={{ gridColumn: `${drawer || !parked.length ? 1 : 2} / -1`, gridRow: bandRow }}>
                    <span>{row.name}</span>
                    <small>{laneTotal}</small>
                  </div>
                )}
                {parked.length > 0 &&
                  drawer &&
                  parked.map((st, i) => (
                    <Cell
                      key={st.id + (row.id ?? '')}
                      style={{ gridColumn: i + 1, gridRow: cellRow }}
                      slim={slim}
                      status={st}
                      laneId={row.id}
                      hasLanes={lanes.length > 0}
                      ids={inRow(state.columns[st.id] ?? [], row.id)}
                      rankOf={() => undefined}
                      queueName={queueName}
                      {...colProps}
                    />
                  ))}
                {main.map((st, j) =>
                  st.meaning === 'done' && !doneOpen ? null : (
                    <Cell
                      key={st.id + (row.id ?? '')}
                      style={{ gridColumn: mainStart + j + 1, gridRow: cellRow }}
                      slim={slim}
                      status={st}
                      laneId={row.id}
                      hasLanes={lanes.length > 0}
                      ids={inRow(visible(st), row.id)}
                      rankOf={(id) => (st.meaning === 'queue' ? (state.columns[st.id] ?? []).indexOf(id) + 1 : undefined)}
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
              {parked.map((st) => st.name).join(', ')} {parkedIds.length}장
            </h3>
            <p>오래된 순이에요. 약속선 앞의 후보라, 오래 묵은 것은 버려도 괜찮아요. 하기로 정한 것만 {queueName}로 옮기세요.</p>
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
                        {fmtDate(c.enteredAt)}부터, {daysSince(c.enteredAt, now)}일
                      </span>
                      {queue && (
                        <button type="button" className="btn sm" onClick={() => move(id, queue.id)}>
                          {queueName}로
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
                        열기
                      </button>
                    </li>
                  )
                })}
            </ul>
            <div className="acts">
              <button className="btn pri" type="button" onClick={() => setBacklogList(false)}>
                닫기
              </button>
            </div>
          </Dialog>
        )}

        <DragOverlay>{dragId && state.cards[dragId] ? <motion.div className="lift" initial={{ rotate: 0, scale: 1 }} animate={{ rotate: 3, scale: 1.05 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}><StickyView card={state.cards[dragId]} info={infoOf(dragId)} compact={meaningOf(config, state.cards[dragId].statusId) === 'parked'} meaning={meaningOf(config, state.cards[dragId].statusId) ?? 'queue'} remindAfterDays={config.rules.remindAfterDays} now={now} overlay /></motion.div> : null}</DragOverlay>
      </DndContext>
    </>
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
  overIds: Set<string>
  limitLabel: (s: Status) => string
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
}) {
  const { store } = useApp()
  const { state } = useBoard(store)
  const { status: s, ids } = props
  const { setNodeRef, isOver } = useDroppable({ id: `cell:${s.id}:${props.laneId ?? ''}` })
  const canWrite = s.meaning !== 'done'
  const shown = s.meaning === 'parked' ? ids.slice(0, BACKLOG_SHOWN) : ids
  const inside = shown.filter((id) => !props.overIds.has(id))
  const outside = shown.filter((id) => props.overIds.has(id))
  const writingHere = props.draft?.statusId === s.id && props.draft.laneId === props.laneId
  const empty: Record<string, string> = {
    queue: '더블클릭하거나 아래를 눌러 할 일을 붙이세요.',
    active: `${props.queueName}에서 하나를 끌어오세요.`,
    waiting: '리뷰, 승인, 답변을 기다리는 일을 여기로 옮기세요.',
    done: '이번 주에 끝낸 일이 여기 쌓여요.',
    parked: '아직 하기로 정하지 않은 일을 여기에 두세요.',
  }
  return (
    <section
      ref={setNodeRef}
      style={props.style}
      className={`cell m-${s.meaning} ${isOver ? 'over' : ''} ${props.shaking ? 'shake' : ''} ${props.slim ? 'slim' : ''}`}
      aria-label={props.hasLanes ? `${s.name}` : s.name}
      onDoubleClick={(e) => {
        if (!canWrite || (e.target as HTMLElement).closest('[data-card], .sticky, button, textarea, .pickbar')) return
        props.onStartDraft(s.id, props.laneId)
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <div className="grid">
          {inside.map((id) => {
            const c = state.cards[id]
            if (!c) return null
            return (
              <Sticky
                key={id}
                card={c}
                compact={s.meaning === 'parked'}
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
                onEditDone={(t) => props.onEditDone(id, t)}
              />
            )
          })}
          {s.meaning === 'parked' && ids.length > BACKLOG_SHOWN && (
            <button type="button" className="more" onClick={props.onShowBacklog}>
              +{ids.length - BACKLOG_SHOWN}장 더 보기
            </button>
          )}
          {writingHere && props.draft && (
            <WritingSticky
              key={'draft' + ids.length}
              bg={props.colors.find((c) => c.id === props.draft!.colorId)?.color ?? PAPER}
              colorName={props.colors.find((c) => c.id === props.draft!.colorId)?.name}
              onCycle={props.colors.length ? props.onDraftCycle : undefined}
              label={`${s.name}에 붙일 스티키`}
              hint={props.colors.length ? 'Enter 붙이기, Tab 색 바꾸기' : 'Enter 붙이기'}
              onSubmit={(t) => props.onDraftDone(t)}
              onCancel={() => props.onDraftDone(null)}
            />
          )}
          {!writingHere &&
            Array.from({ length: props.slots ?? 0 }).map((_, i) => (
              <div key={'slot' + i} className="slot" aria-hidden="true">
                빈 자리
              </div>
            ))}
        </div>
        {outside.length > 0 && (
          <>
            <div className="limit-line" role="note">
              <span>
                {props.limitLabel(s)} · 넘친 {outside.length}장
              </span>
            </div>
            <div className="grid over-grid">
            {outside.map((id) => {
            const c = state.cards[id]
            if (!c) return null
            return (
              <Sticky
                key={id}
                card={c}
                compact={s.meaning === 'parked'}
                info={props.infoOf(id)}
                colors={props.colors}
                allMarks={props.allMarks}
                meaning={s.meaning}
                rank={undefined}
                remindAfterDays={props.remindAfterDays}
                now={props.now}
                selected={props.selected === id}
                picked={props.picked === id}
                dim={props.dimOf(id)}
                spill
                statuses={props.statuses}
                onPick={() => props.onPick(id)}
                onOpen={() => props.onOpen(id)}
                onMove={(to) => props.onMove(id, to)}
                onColor={(cid) => props.onColor(id, cid)}
                onToggleMark={(mid) => props.onToggleMark(id, mid)}
                onInterrupt={() => props.onInterrupt(id)}
                editing={props.editing === id}
                onEdit={() => props.onEdit(id)}
                onEditDone={(t) => props.onEditDone(id, t)}
              />
            )
          })}
            </div>
          </>
        )}
      </SortableContext>
      {ids.length === 0 && !writingHere && !props.slots && !props.hasLanes && <p className="empty">{empty[s.meaning]}</p>}
      {canWrite && !writingHere && (
        <button type="button" className="add" onClick={() => props.onStartDraft(s.id, props.laneId)}>
          + 붙이기
        </button>
      )}
    </section>
  )
}

/** 접힌 백로그. 카드를 여기로 끌면 레인은 그대로 두고 백로그로 들어간다 */
function Rail({ statusId, name, count, onOpen, style }: { statusId: string; name: string; count: number; onOpen: () => void; style?: CSSProperties }) {
  const { setNodeRef, isOver } = useDroppable({ id: `cell:${statusId}:*` })
  return (
    <button ref={setNodeRef} type="button" style={style} className={`rail ${isOver ? 'over' : ''}`} onClick={onOpen} aria-label={`${name} ${count}장, 펼치기`} title={`${name} 펼치기`}>
      <span className="chev" aria-hidden="true">›</span>
      <span className="v">{name}</span>
      <span className="n">{count}</span>
    </button>
  )
}

/** 접힌 완료 칸: 이번 주 끝낸 스티키를 색 조각으로만 보여 준다. 여기로 끌면 완료로 옮겨진다 */
function DoneRail({ statusId, name, ids, colorOf, onOpen, style }: { statusId: string; name: string; ids: string[]; colorOf: (id: string) => string; onOpen: () => void; style?: CSSProperties }) {
  const { setNodeRef, isOver } = useDroppable({ id: `cell:${statusId}:*` })
  return (
    <button ref={setNodeRef} type="button" style={style} className={`rail done ${isOver ? 'over' : ''}`} onClick={onOpen} aria-label={`${name} 이번 주 ${ids.length}장, 펼치기`} title={`${name} 펼치기`}>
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
