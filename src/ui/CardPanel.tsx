import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Expandable } from '@/components/ui/expandable'
import { GlowField } from '@/components/ui/glow-field'
import { PillSelect } from '@/components/ui/pill-select'
import { PrioBadge } from './Priority'
import { meaningOf } from '../domain/metrics'
import { colorOf, dependents } from '../domain/marks'
import { daysSince, fmtDate, fmtDateTime } from '../domain/time'
import { PAPER, type Config, type EditablePatch, type WorkEvent } from '../domain/types'
import { useBoard } from '../store/boardStore'
import { useActions } from './actions'
import { useApp } from './context'

function describe(e: WorkEvent, config: Config): { text: string; reason?: string } {
  const name = (id: string) => config.statuses.find((s) => s.id === id)?.name ?? '(지운 상태)'
  switch (e.type) {
    case 'created':
      return { text: `${name(e.statusId)} 칸에 붙임` }
    case 'moved':
      return { text: `${name(e.to)} 칸으로 옮김${e.waitingOn ? `, 대기: ${e.waitingOn}` : ''}`, reason: e.reason }
    case 'edited':
      return {
        text:
          '수정: ' +
          Object.keys(e.patch)
            .map((k) => ({ title: '제목', kind: '유형', waitingOn: '기다리는 것', blocking: '나를 기다리는 사람', note: '메모', colorId: '스티키 색', marks: '표시', after: '먼저 끝나야 하는 일', laneId: '레인', parentId: '상위 업무', ref: '카드 ID', due: '종료일', priorityId: '우선순위', notePath: '노트' })[k] ?? k)
            .join(', '),
      }
    case 'reordered':
      return { text: '순서 바꿈' }
    case 'deleted':
      return { text: '지움' }
    case 'restored':
      return { text: '되살림' }
    case 'interrupted':
      return { text: '다른 업무로 홀딩됨' }
    case 'reflected':
      return { text: '' }
  }
}

export function CardPanel({ id }: { id: string }) {
  const { store, openCard, toast, host } = useApp()
  const { state, config, events } = useBoard(store)
  const { move } = useActions()
  const c = state.cards[id]
  const [draft, setDraft] = useState({ title: '', waitingOn: '', blocking: '', note: '', ref: '' })
  const [confirmDel, setConfirmDel] = useState(false)
  const headRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => headRef.current?.focus(), [id])

  // 카드 내용이 바뀌면 고치던 칸을 새 내용으로 맞춘다
  const cTitle = c?.title ?? ''
  const cWaiting = c?.waitingOn ?? ''
  const cBlocking = c?.blocking ?? ''
  const cNote = c?.note ?? ''
  const cRef = c?.ref ?? ''
  useEffect(() => {
    setDraft({ title: cTitle, waitingOn: cWaiting, blocking: cBlocking, note: cNote, ref: cRef })
    setConfirmDel(false)
  }, [id, cTitle, cWaiting, cBlocking, cNote, cRef])

  if (!c) return null
  const meaning = meaningOf(config, c.statusId)
  const status = config.statuses.find((s) => s.id === c.statusId)
  const deps = dependents(c, state)
  const kids = Object.values(state.cards).filter((x) => x.parentId === id)
  const parent = c.parentId ? state.cards[c.parentId] : undefined
  const started = events.find((e) => (e.type === 'moved' || e.type === 'created') && e.id === id && (e.meaning === 'active' || e.meaning === 'waiting'))?.at
  const hist = events.filter((e) => 'id' in e && e.id === id).reverse()
  const queueIdx = meaning === 'queue' || meaning === 'active' ? state.columns[c.statusId].indexOf(id) : -1
  const age = daysSince(c.enteredAt, Date.now())
  const bg = colorOf(c, config)
  const waitSugg = [...new Set(Object.values(state.cards).map((x) => x.waitingOn.trim()).filter(Boolean))].slice(0, 6)
  const edit = (patch: EditablePatch) => void store.dispatch({ type: 'edited', id, patch })

  const commit = (k: keyof typeof draft) => {
    const v = draft[k].trim()
    if (v === c[k] || (k === 'title' && !v)) return
    edit({ [k]: v })
  }
  const pendingAfter = c.after.filter((a) => state.cards[a] && meaningOf(config, state.cards[a].statusId) !== 'done')
  const linkSummary = [parent && `상위: ${parent.title}`, c.after.length > 0 && `먼저 할 일 ${pendingAfter.length}/${c.after.length}`, deps.length > 0 && `기다리는 일 ${deps.length}`, c.blocking && `나를 기다림: ${c.blocking}`].filter(Boolean).join(' · ') || '없음'
  const infoSummary = [c.ref, c.due && `마감 ${c.due.slice(5).replace('-', '/')}`, config.lanes.find((l) => l.id === c.laneId)?.name].filter(Boolean).join(' · ') || '없음'

  return (
    <motion.aside
      className="panel"
      aria-labelledby="panel-t"
      onKeyDown={(e) => e.key === 'Escape' && openCard(null)}
      initial={{ x: 28, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ type: 'spring', bounce: 0.12, duration: 0.42 }}
    >
      <div className="panel-h" ref={headRef} tabIndex={-1}>
        <span className="sr" id="panel-t">
          카드 상세
        </span>
        <span className="ph-status">
          <i style={{ background: bg }} />
          {status?.name}
        </span>
        <span className={`ph-age ${age >= 7 && meaning !== 'done' && meaning !== 'parked' ? 'old' : ''}`}>{meaning === 'done' ? (c.doneAt ? `${fmtDate(c.doneAt)} 끝냄` : '끝냄') : age ? `${age}일째` : '오늘부터'}</span>
        <button className="x" type="button" onClick={() => openCard(null)} aria-label="닫기">
          ×
        </button>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={id} className="panel-b" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.16 }}>
          <div className="panel-sticky" style={{ background: bg }}>
            {(parent || c.ref) && (
              <div className="ps-top">
                {parent && <span>{parent.title}</span>}
                {c.ref && <b>{c.ref}</b>}
              </div>
            )}
            <textarea
              ref={titleRef}
              className="ps-title"
              rows={1}
              value={draft.title}
              aria-labelledby="panel-t"
              onChange={(e) => setDraft({ ...draft, title: e.target.value.replace(/\n/g, ' ') })}
              onBlur={() => commit('title')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  e.currentTarget.blur()
                }
              }}
            />
            <div className="ps-foot">
              <span>붙인 날 {fmtDate(c.createdAt)}</span>
              {started && <span>시작 {fmtDate(started)}</span>}
              {c.doneAt && <span>끝냄 {fmtDate(c.doneAt)}</span>}
            </div>
          </div>

          <section className="pf">
            <h3 className="pf-t">옮기기</h3>
            <PillSelect label="옮기기" value={c.statusId} options={config.statuses.map((s) => ({ id: s.id, label: s.name }))} onChange={(sid) => { if (sid !== c.statusId) void move(id, sid) }} />
            {queueIdx >= 0 && (
              <div className="order">
                <span>{meaning === 'active' ? <>끝낼 순서 위에서 <b>{queueIdx + 1}번째</b></> : <>시작 순서 <b>{queueIdx + 1}번</b></>}</span>
                <button type="button" disabled={queueIdx === 0} onClick={() => void move(id, c.statusId, 0)}>
                  맨 위로
                </button>
                <button type="button" disabled={queueIdx === 0} onClick={() => void move(id, c.statusId, Math.max(0, queueIdx - 1))} aria-label="한 칸 위로">
                  ↑
                </button>
                <button type="button" onClick={() => void move(id, c.statusId, queueIdx + 1)} aria-label="한 칸 아래로">
                  ↓
                </button>
              </div>
            )}
          </section>

          {config.priorities.length > 0 ? (
            <section className="pf">
              <h3 className="pf-t">우선순위</h3>
              <PillSelect
                label="우선순위"
                value={c.priorityId ?? '__none'}
                options={[{ id: '__none', label: '없음' }, ...config.priorities.map((x, i) => ({ id: x.id, label: <PrioBadge name={x.name} level={i} /> }))]}
                onChange={(pid) => {
                  const v = pid === '__none' ? null : pid
                  if (v !== c.priorityId) edit({ priorityId: v })
                }}
              />
            </section>
          ) : (
            <section className="pf">
              <h3 className="pf-t">우선순위</h3>
              <p className="hint">
                우선순위 등급이 아직 없어요. <a href="#rules">내 규칙</a>에서 P1 · P2 · P3나 긴급 · 높음 · 보통으로 한 번에 만들 수 있어요.
              </p>
            </section>
          )}

          {meaning === 'waiting' && (
            <section className="pf">
              <label className="pf-t" htmlFor="f-wait">
                기다리는 것
              </label>
              <GlowField>
                <input id="f-wait" className="gf-inp" autoComplete="off" value={draft.waitingOn} onChange={(e) => setDraft({ ...draft, waitingOn: e.target.value })} onBlur={() => commit('waitingOn')} />
              </GlowField>
              {waitSugg.length > 0 && (
                <div className="sugg">
                  {waitSugg.map((x) => (
                    <button key={x} type="button" aria-pressed={c.waitingOn === x} onClick={() => edit({ waitingOn: x })}>
                      {x}
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          <section className="pf">
            <h3 className="pf-t">스티키 색</h3>
            {config.colors.length ? (
              <PillSelect
                label="스티키 색"
                value={c.colorId ?? '__paper'}
                options={[{ id: '__paper', label: '기본', color: PAPER }, ...config.colors.map((k) => ({ id: k.id, label: k.name, color: k.color }))]}
                onChange={(cid) => {
                  const v = cid === '__paper' ? null : cid
                  if (v !== c.colorId) edit({ colorId: v })
                }}
              />
            ) : (
              <p className="hint">
                색이 아직 없어요. <a href="#rules">내 규칙</a>에서 만들 수 있어요.
              </p>
            )}
          </section>

          <section className="pf">
            <h3 className="pf-t">표시</h3>
            {config.marks.length ? (
              <PillSelect
                multi
                label="표시"
                value={c.marks}
                options={config.marks.map((m) => ({ id: m.id, label: m.name }))}
                onChange={(mid) => edit({ marks: c.marks.includes(mid) ? c.marks.filter((x) => x !== mid) : [...c.marks, mid] })}
              />
            ) : (
              <p className="hint">
                표시가 아직 없어요. <a href="#rules">내 규칙</a>에서 만들 수 있어요.
              </p>
            )}
          </section>

          <section className="pf">
            <h3 className="pf-t">다른 업무로 인해 홀딩된 횟수</h3>
            <div className="hold">
              <span className="hold-n">
                <motion.b key={c.interrupts} initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
                  {c.interrupts}
                </motion.b>
                번
              </span>
              <span className="hold-dots" aria-hidden="true">
                <AnimatePresence initial={false}>
                  {Array.from({ length: Math.min(c.interrupts, 12) }).map((_, i) => (
                    <motion.i key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', bounce: 0.5, duration: 0.4 }} />
                  ))}
                </AnimatePresence>
              </span>
              <button type="button" className="hold-btn" onClick={() => void store.dispatch({ type: 'interrupted', id })}>
                홀딩 +1
              </button>
            </div>
          </section>

          <section className="pf">
            <div className="pf-row">
              <label className="pf-t" htmlFor="f-note">
                메모
              </label>
              {host.openCardNote && (
                <button type="button" className="note-link" onClick={() => void host.openCardNote?.(c, store)}>
                  {c.notePath ? `노트 열기 · ${c.notePath.split('/').pop()?.replace(/\.md$/, '')}` : '노트 만들기'}
                </button>
              )}
            </div>
            <GlowField>
              <textarea id="f-note" className="gf-inp" rows={3} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} onBlur={() => commit('note')} />
            </GlowField>
          </section>

          <div className="exp-group">
            <Expandable title="연결" summary={linkSummary}>
              <div className="pf">
                <label className="pf-t" htmlFor="f-parent">
                  상위 업무 (표제)
                </label>
                <GlowField>
                  <select id="f-parent" className="gf-inp" value={c.parentId ?? ''} onChange={(e) => edit({ parentId: e.target.value || null })}>
                    <option value="">없음</option>
                    {Object.values(state.cards)
                      .filter((x) => x.id !== id && x.parentId !== id)
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.title}
                        </option>
                      ))}
                  </select>
                </GlowField>
                {kids.length > 0 && (
                  <p className="hint">
                    이 카드가 상위 업무예요. 하위 업무 {kids.length}개 중 {kids.filter((k) => meaningOf(config, k.statusId) === 'done').length}개 끝남: {kids.map((k) => k.title).join(', ')}
                  </p>
                )}
              </div>
              <div className="pf">
                <label className="pf-t" htmlFor="f-after">
                  먼저 끝나야 하는 일
                </label>
                {c.after.length > 0 && (
                  <ul className="links">
                    {c.after.map((aid) => {
                      const a = state.cards[aid]
                      if (!a) return null
                      const fin = meaningOf(config, a.statusId) === 'done'
                      return (
                        <li key={aid}>
                          <span className="swatch sm" style={{ background: colorOf(a, config) }} />
                          <span className={fin ? 'fin' : ''}>{a.title}</span>
                          <span className="st">{fin ? '끝남' : config.statuses.find((x) => x.id === a.statusId)?.name}</span>
                          <button type="button" className="x sm" aria-label={`${a.title} 연결 끊기`} onClick={() => edit({ after: c.after.filter((x) => x !== aid) })}>
                            ×
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
                <GlowField>
                  <select id="f-after" className="gf-inp" value="" onChange={(e) => e.target.value && edit({ after: [...c.after, e.target.value] })}>
                    <option value="">스티키 고르기</option>
                    {Object.values(state.cards)
                      .filter((x) => x.id !== id && !c.after.includes(x.id) && !x.after.includes(id) && meaningOf(config, x.statusId) !== 'done')
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.title}
                        </option>
                      ))}
                  </select>
                </GlowField>
                {deps.length > 0 && <p className="hint">이 일이 끝나야 시작할 수 있는 일: {deps.map((x) => x.title).join(', ')}</p>}
              </div>
              <div className="pf">
                <label className="pf-t" htmlFor="f-blk">
                  나를 기다리는 사람
                </label>
                <GlowField>
                  <input id="f-blk" className="gf-inp" value={draft.blocking} onChange={(e) => setDraft({ ...draft, blocking: e.target.value })} onBlur={() => commit('blocking')} />
                </GlowField>
              </div>
            </Expandable>

            <Expandable title="카드 정보" summary={infoSummary}>
              <div className="two">
                <div className="pf">
                  <label className="pf-t" htmlFor="f-ref" title="Notion, Jira 같은 곳의 티켓 번호">
                    카드 ID (티켓 번호)
                  </label>
                  <GlowField>
                    <input id="f-ref" className="gf-inp" value={draft.ref} onChange={(e) => setDraft({ ...draft, ref: e.target.value })} onBlur={() => commit('ref')} />
                  </GlowField>
                </div>
                <div className="pf">
                  <label className="pf-t" htmlFor="f-due" title="끝내야 하는 날. 지나면 스티키에 마감 지남이 보여요">
                    종료일 (마감)
                  </label>
                  <GlowField>
                    <input id="f-due" className="gf-inp" type="date" value={c.due} onChange={(e) => edit({ due: e.target.value })} />
                  </GlowField>
                </div>
              </div>
              {config.lanes.length > 0 && (
                <div className="pf">
                  <h4 className="pf-t">레인</h4>
                  <PillSelect label="레인" value={c.laneId} options={config.lanes.map((l) => ({ id: l.id, label: l.name }))} onChange={(lid) => lid !== c.laneId && edit({ laneId: lid })} />
                </div>
              )}
            </Expandable>

            <Expandable title="이동 기록" summary={`${hist.length}건`}>
              <ol className="hist2">
                {hist.map((e) => {
                  const d = describe(e, config)
                  return (
                    <li key={e.seq} className={d.reason ? 'r' : ''}>
                      <time>{fmtDateTime(e.at)}</time>
                      <span>{d.text}</span>
                      {d.reason && <em>한도를 넘김: {d.reason}</em>}
                    </li>
                  )
                })}
              </ol>
            </Expandable>
          </div>

          <button
            className={`del ${confirmDel ? 'armed' : ''}`}
            type="button"
            onBlur={() => setConfirmDel(false)}
            onClick={() => {
              if (!confirmDel) return setConfirmDel(true)
              const snapshot = structuredClone(c)
              const index = state.columns[c.statusId].indexOf(id)
              void store.dispatch({ type: 'deleted', id, snapshot, index }).then(() => {
                openCard(null)
                toast(`‘${snapshot.title}’을 지웠어요`, { label: '되돌리기', run: () => void store.dispatch({ type: 'restored', id, snapshot, index }) })
              })
            }}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={String(confirmDel)} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.15 }}>
                {confirmDel ? '한 번 더 누르면 지워져요' : '카드 지우기'}
              </motion.span>
            </AnimatePresence>
          </button>
        </motion.div>
      </AnimatePresence>
    </motion.aside>
  )
}
