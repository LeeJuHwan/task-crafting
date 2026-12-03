import { useElapsed } from './HoldClock'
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
import { fmtMinutes, holdsOf } from '../domain/tracking'
import { uid, useBoard } from '../store/boardStore'
import { useActions } from './actions'
import { DoneCheck } from './Badges'
import { EMOJIS } from './emojis'
import { DatePicker } from './DatePicker'
import { EmojiPicker } from './EmojiPicker'
import { MemoField } from './MemoField'
import { waitReasons } from '../domain/scope'
import { CardPicker } from './CardPicker'
import { useApp } from './context'
import { t } from '../i18n'

function describe(e: WorkEvent, config: Config): { text: string; reason?: string } {
  const name = (id: string) => config.statuses.find((s) => s.id === id)?.name ?? t('(지운 상태)')
  switch (e.type) {
    case 'created':
      return { text: t('{status} 칸에 붙임', { status: name(e.statusId) }) }
    case 'moved':
      return { text: t('{status} 칸으로 옮김', { status: name(e.to) }) + (e.waitingOn ? t(', 대기: {why}', { why: e.waitingOn }) : ''), reason: e.reason }
    case 'edited':
      return {
        text:
          t('수정: ') +
          Object.keys(e.patch)
            .map((k) => {
              const label = ({ title: '제목', kind: '유형', waitingOn: '기다리는 것', blocking: '나를 기다리는 사람', note: '메모', colorId: '스티키 색', marks: '표시', after: '먼저 끝나야 하는 일', laneId: '레인', parentId: '상위 업무', ref: '카드 ID', due: '종료일', priorityId: '우선순위', notePath: '노트', emoji: '이모지' } as Record<string, string>)[k]
              return label ? t(label) : k
            })
            .join(', '),
      }
    case 'reordered':
      return { text: t('순서 바꿈') }
    case 'deleted':
      return { text: t('지움') }
    case 'restored':
      return { text: t('되살림') }
    case 'interrupted':
      return { text: t('홀딩{why}', { why: e.reason ? `: ${e.reason}` : '' }) }
    case 'interruptRemoved':
      return { text: t('홀딩 기록 지움') }
    case 'overrideRemoved':
      return { text: t('한도 넘김 기록 지움') }
    case 'interruptEnded':
      return { text: t('홀딩 끝, 다시 시작') }
    case 'interruptNoted':
      return { text: t('홀딩 사유: {why}', { why: e.reason || t('없음') }) + (e.minutes ? `, ${fmtMinutes(e.minutes)}` : '') }
    case 'reflected':
    case 'reflectionChecked':
    case 'dayNoted':
    case 'dayChecked':
      return { text: '' }
  }
}

export function CardPanel({ id }: { id: string }) {
  const { store, openCard, toast, host } = useApp()
  const { state, config, events } = useBoard(store)
  const { move, hold, resumeHold, noteHold, removeHold } = useActions()
  const c = state.cards[id]
  const [draft, setDraft] = useState({ title: '', waitingOn: '', blocking: '', note: '', ref: '' })
  const [confirmDel, setConfirmDel] = useState(false)
  const headRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => headRef.current?.focus(), [id])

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
  const myHolds = holdsOf(events).filter((h) => h.id === id)
  const holdMinutes = myHolds.reduce((n, h) => n + (h.minutes ?? 0), 0)
  const meaning = meaningOf(config, c.statusId)
  const status = config.statuses.find((s) => s.id === c.statusId)
  const deps = dependents(c, state)
  const kids = Object.values(state.cards).filter((x) => x.parentId === id)
  const below = new Set<string>()
  const walk = (pid: string) => Object.values(state.cards).forEach((x) => x.parentId === pid && !below.has(x.id) && (below.add(x.id), walk(x.id)))
  walk(id)
  const above = new Set<string>()
  for (let p = c.parentId; p && !above.has(p); p = state.cards[p]?.parentId ?? null) above.add(p)
  const addChild = async (title: string) => {
    const queue = config.statuses.find((x) => x.meaning === 'queue')
    if (!queue) return
    const kid = uid()
    await store.dispatch({ type: 'created', id: kid, title, colorId: c.colorId, marks: [], priorityId: c.priorityId, laneId: c.laneId, statusId: queue.id, meaning: 'queue' })
    await store.dispatch({ type: 'edited', id: kid, patch: { parentId: id } })
    toast(t('하위 업무를 {status}에 붙였어요', { status: queue.name }))
  }
  const parent = c.parentId ? state.cards[c.parentId] : undefined
  const started = events.find((e) => (e.type === 'moved' || e.type === 'created') && e.id === id && (e.meaning === 'active' || e.meaning === 'waiting'))?.at
  const hist = events.filter((e) => 'id' in e && e.id === id).reverse()
  const queueIdx = meaning === 'queue' || meaning === 'active' ? state.columns[c.statusId].indexOf(id) : -1
  const age = daysSince(c.enteredAt, Date.now())
  const bg = colorOf(c, config)
  const waitSugg = waitReasons(state, config, c).slice(0, 6)
  const edit = (patch: EditablePatch) => void store.dispatch({ type: 'edited', id, patch })

  const commit = (k: keyof typeof draft) => {
    const v = draft[k].trim()
    if (v === c[k] || (k === 'title' && !v)) return
    edit({ [k]: v })
  }
  const pendingAfter = c.after.filter((a) => state.cards[a] && meaningOf(config, state.cards[a].statusId) !== 'done')
  const linkVals = [parent && t('상위: {title}', { title: parent.title }), c.after.length > 0 && t('먼저 할 일 {a}/{b}', { a: pendingAfter.length, b: c.after.length }), deps.length > 0 && t('기다리는 일 {n}', { n: deps.length }), c.blocking && t('나를 기다림: {who}', { who: c.blocking })].filter(Boolean)
  const linkSummary = linkVals.join(', ') || t('상위 업무, 먼저 할 일, 나를 기다리는 사람')
  const infoVals = [c.ref, c.due && t('마감 {date}', { date: c.due.slice(5).replace('-', '/') }), config.lanes.find((l) => l.id === c.laneId)?.name].filter(Boolean)
  const infoSummary = infoVals.join(', ') || (config.lanes.length ? t('카드 ID, 마감일, 레인') : t('카드 ID, 마감일'))
  const secOpen = (k: string) => host.prefs.get(`flow:sec:${k}`) !== '0'
  const setSec = (k: string) => (v: boolean) => host.prefs.set(`flow:sec:${k}`, v ? '1' : '0')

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
          {t('카드 상세')}
        </span>
        <span className="ph-status">
          <i style={{ background: bg }} />
          {status?.name}
        </span>
        <span className={`ph-age ${age >= 7 && meaning !== 'done' && meaning !== 'parked' ? 'old' : ''}`}>{meaning === 'done' ? (
          <>
            <DoneCheck /> {c.doneAt ? fmtDate(c.doneAt) : ''}
          </>
        ) : age ? t('{n}일째', { n: age }) : t('오늘부터')}</span>
        <button className="x" type="button" onClick={() => openCard(null)} aria-label={t('닫기')}>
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
              <span>{t('붙인 날 {date}', { date: fmtDate(c.createdAt) })}</span>
              {started && <span>{t('시작 {date}', { date: fmtDate(started) })}</span>}
              {c.doneAt && (
                <span>
                  <DoneCheck /> {fmtDate(c.doneAt)}
                </span>
              )}
            </div>
          </div>

          <section className="pf">
            <h3 className="pf-t">{t('옮기기')}</h3>
            <PillSelect className="st-pills" label={t('옮기기')} value={c.statusId} options={config.statuses.map((s) => ({ id: s.id, label: s.name, color: s.color }))} onChange={(sid) => { if (sid !== c.statusId) void move(id, sid) }} />
            {queueIdx >= 0 && (
              <div className="order">
                <span>{meaning === 'active' ? <>{t('끝낼 순서 위에서')} <b>{t('{n}번째', { n: queueIdx + 1 })}</b></> : <>{t('시작 순서')} <b>{t('{n}번@order', { n: queueIdx + 1 })}</b></>}</span>
                <button type="button" disabled={queueIdx === 0} onClick={() => void move(id, c.statusId, 0)}>
                  {t('맨 위로')}
                </button>
                <button type="button" disabled={queueIdx === 0} onClick={() => void move(id, c.statusId, Math.max(0, queueIdx - 1))} aria-label={t('한 칸 위로')}>
                  ↑
                </button>
                <button type="button" onClick={() => void move(id, c.statusId, queueIdx + 1)} aria-label={t('한 칸 아래로')}>
                  ↓
                </button>
              </div>
            )}
          </section>

          {config.priorities.length > 0 ? (
            <section className="pf">
              <h3 className="pf-t">{t('우선순위')}</h3>
              <PillSelect
                label={t('우선순위')}
                value={c.priorityId ?? '__none'}
                options={[{ id: '__none', label: t('없음') }, ...config.priorities.map((x, i) => ({ id: x.id, label: <PrioBadge name={x.name} level={i} /> }))]}
                onChange={(pid) => {
                  const v = pid === '__none' ? null : pid
                  if (v !== c.priorityId) edit({ priorityId: v })
                }}
              />
            </section>
          ) : (
            <section className="pf">
              <h3 className="pf-t">{t('우선순위')}</h3>
              <p className="hint">
                <a href="#rules">{t('내 규칙에서 만들기')}</a>
              </p>
            </section>
          )}

          {meaning === 'waiting' && (
            <section className="pf">
              <label className="pf-t" htmlFor="f-wait">
                {t('기다리는 것')}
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
            <h3 className="pf-t">{t('스티키 색')}</h3>
            {config.colors.length ? (
              <PillSelect
                label={t('스티키 색')}
                value={c.colorId ?? '__paper'}
                options={[{ id: '__paper', label: t('기본'), color: PAPER }, ...config.colors.map((k) => ({ id: k.id, label: k.name, color: k.color }))]}
                onChange={(cid) => {
                  const v = cid === '__paper' ? null : cid
                  if (v !== c.colorId) edit({ colorId: v })
                }}
              />
            ) : (
              <p className="hint">
                <a href="#rules">{t('내 규칙에서 만들기')}</a>
              </p>
            )}
          </section>

          <section className="pf">
            <h3 className="pf-t">{t('이모지')}</h3>
            <div className="emo-row">
              {[...EMOJIS, ...(c.emoji && !EMOJIS.includes(c.emoji) ? [c.emoji] : [])].map((x) => (
                <button key={x} type="button" className="emo" aria-pressed={c.emoji === x} onClick={() => edit({ emoji: c.emoji === x ? '' : x })}>
                  {x}
                </button>
              ))}
              <EmojiPicker value={c.emoji || undefined} label={t('이모지 더 보기')} trigger="＋" onChange={(v) => edit({ emoji: v ?? '' })} />
            </div>
          </section>

          <section className="pf">
            <h3 className="pf-t">{t('표시')}</h3>
            {config.marks.length ? (
              <PillSelect
                multi
                label={t('표시')}
                value={c.marks}
                options={config.marks.map((m) => ({ id: m.id, label: m.name }))}
                onChange={(mid) => edit({ marks: c.marks.includes(mid) ? c.marks.filter((x) => x !== mid) : [...c.marks, mid] })}
              />
            ) : (
              <p className="hint">
                <a href="#rules">{t('내 규칙에서 만들기')}</a>
              </p>
            )}
          </section>

          <section className="pf">
            <h3 className="pf-t">{t('홀딩')}</h3>
            <div className="hold">
              <span className="hold-n">
                <motion.b key={c.interrupts} initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
                  {c.interrupts}
                </motion.b>
                {t('번')}{holdMinutes > 0 && <span className="hold-s">{fmtMinutes(holdMinutes)}</span>}
              </span>
              <span className="hold-dots" aria-hidden="true">
                <AnimatePresence initial={false}>
                  {Array.from({ length: Math.min(c.interrupts, 12) }).map((_, i) => (
                    <motion.i key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', bounce: 0.5, duration: 0.4 }} />
                  ))}
                </AnimatePresence>
              </span>
              {c.holdSince != null ? (
                <ResumeButton since={c.holdSince} onClick={() => void resumeHold(id)} />
              ) : (
                <button type="button" className="hold-btn" onClick={() => void hold(id)}>
                  {t('홀딩 +1')}
                </button>
              )}
            </div>
            {myHolds.length > 0 && (
              <ul className="hold-list">
                {[...myHolds]
                  .reverse()
                  .slice(0, 5)
                  .map((h) => (
                    <li key={h.at}>
                      <span className="w">{fmtDateTime(h.at)}</span>
                      <span className={`r ${h.reason ? '' : 'none'}`}>
                        {h.reason || t('사유 없음')}
                        {h.minutes ? `, ${fmtMinutes(h.minutes)}` : ''}
                      </span>
                      <button type="button" className="link-btn" onClick={() => void noteHold(id, h.at)}>
                        {h.reason || h.minutes ? t('고치기') : t('사유 적기')}
                      </button>
                      <button type="button" className="x sm" aria-label={t('{date} 홀딩 지우기', { date: fmtDateTime(h.at) })} title={t('이 홀딩 지우기')} onClick={() => void removeHold(id, h.at)}>
                        ×
                      </button>
                    </li>
                  ))}
              </ul>
            )}
          </section>

          <section className="pf">
            <div className="pf-row">
              <label className="pf-t" htmlFor="f-note" id="f-note-l">
                {t('메모')}
              </label>
              {host.openCardNote && (
                <button type="button" className="note-link" onClick={() => void host.openCardNote?.(c, store)}>
                  {c.notePath ? t('노트 열기: {name}', { name: c.notePath.split('/').pop()?.replace(/\.md$/, '') ?? '' }) : t('노트 만들기')}
                </button>
              )}
            </div>
            <MemoField id="f-note" value={draft.note} onChange={(note) => setDraft((d) => ({ ...d, note }))} onCommit={() => commit('note')} />
          </section>

          <div className="exp-group">
            <Expandable title={t('연결')} summary={linkSummary} muted={!linkVals.length} defaultOpen={secOpen('links')} onOpenChange={setSec('links')}>
              <div className="pf">
                <span className="pf-t">{t('상위 업무')}</span>
                {parent ? (
                  <ul className="links">
                    <li>
                      <span className="swatch sm" style={{ background: colorOf(parent, config) }} />
                      <button type="button" className="link-t" onClick={() => openCard(parent.id)}>
                        {parent.title}
                      </button>
                      <span className="st">{config.statuses.find((x) => x.id === parent.statusId)?.name}</span>
                      <button type="button" className="x sm" aria-label={t('상위 업무 연결 끊기')} onClick={() => edit({ parentId: null })}>
                        ×
                      </button>
                    </li>
                  </ul>
                ) : (
                  <CardPicker cards={Object.values(state.cards).filter((x) => x.id !== id && !below.has(x.id))} config={config} label={t('상위 업무 고르기')} onPick={(pid) => edit({ parentId: pid })} />
                )}
              </div>
              <div className="pf">
                <span className="pf-t">
                  {t('하위 업무')}{kids.length > 0 && ` ${kids.filter((k) => meaningOf(config, k.statusId) === 'done').length}/${kids.length}`}
                </span>
                {kids.length > 0 && (
                  <ul className="links">
                    {kids.map((k) => {
                      const fin = meaningOf(config, k.statusId) === 'done'
                      return (
                        <li key={k.id}>
                          <span className="swatch sm" style={{ background: colorOf(k, config) }} />
                          <button type="button" className={`link-t ${fin ? 'fin' : ''}`} onClick={() => openCard(k.id)}>
                            {k.title}
                          </button>
                          <span className="st">{fin ? <DoneCheck /> : config.statuses.find((x) => x.id === k.statusId)?.name}</span>
                          <button type="button" className="x sm" aria-label={t('{title} 하위에서 빼기', { title: k.title })} onClick={() => void store.dispatch({ type: 'edited', id: k.id, patch: { parentId: null } })}>
                            ×
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
                <CardPicker
                  cards={Object.values(state.cards).filter((x) => x.id !== id && x.parentId !== id && !above.has(x.id))}
                  config={config}
                  label={t('하위 업무 추가')}
                  onPick={(kid) => void store.dispatch({ type: 'edited', id: kid, patch: { parentId: id } })}
                  onCreate={(title) => void addChild(title)}
                />
              </div>
              <div className="pf">
                <span className="pf-t">{t('먼저 끝나야 하는 일')}</span>
                {c.after.length > 0 && (
                  <ul className="links">
                    {c.after.map((aid) => {
                      const a = state.cards[aid]
                      if (!a) return null
                      const fin = meaningOf(config, a.statusId) === 'done'
                      return (
                        <li key={aid}>
                          <span className="swatch sm" style={{ background: colorOf(a, config) }} />
                          <button type="button" className={`link-t ${fin ? 'fin' : ''}`} onClick={() => openCard(a.id)}>
                            {a.title}
                          </button>
                          <span className="st">{fin ? <DoneCheck /> : config.statuses.find((x) => x.id === a.statusId)?.name}</span>
                          <button type="button" className="x sm" aria-label={t('{title} 연결 끊기', { title: a.title })} onClick={() => edit({ after: c.after.filter((x) => x !== aid) })}>
                            ×
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
                <CardPicker
                  cards={Object.values(state.cards).filter((x) => x.id !== id && !c.after.includes(x.id) && !x.after.includes(id) && meaningOf(config, x.statusId) !== 'done')}
                  config={config}
                  label={t('먼저 끝나야 하는 일 추가')}
                  onPick={(aid) => edit({ after: [...c.after, aid] })}
                />
                {deps.length > 0 && <p className="hint">{t('기다리는 일: {list}', { list: deps.map((x) => x.title).join(', ') })}</p>}
              </div>
              <div className="pf">
                <label className="pf-t" htmlFor="f-blk">
                  {t('나를 기다리는 사람')}
                </label>
                <GlowField>
                  <input id="f-blk" className="gf-inp" value={draft.blocking} onChange={(e) => setDraft({ ...draft, blocking: e.target.value })} onBlur={() => commit('blocking')} />
                </GlowField>
              </div>
            </Expandable>

            <Expandable title={t('카드 정보')} summary={infoSummary} muted={!infoVals.length} defaultOpen={secOpen('info')} onOpenChange={setSec('info')}>
              <div className="two">
                <div className="pf">
                  <label className="pf-t" htmlFor="f-ref">
                    {t('카드 ID (티켓 번호)')}
                  </label>
                  <GlowField>
                    <input id="f-ref" className="gf-inp" value={draft.ref} onChange={(e) => setDraft({ ...draft, ref: e.target.value })} onBlur={() => commit('ref')} />
                  </GlowField>
                </div>
                <div className="pf">
                  <label className="pf-t" htmlFor="f-due">
                    {t('종료일 (마감)')}
                  </label>
                  <DatePicker id="f-due" value={c.due} onChange={(v) => v !== c.due && edit({ due: v })} />
                </div>
              </div>
              {config.lanes.length > 0 && (
                <div className="pf">
                  <h4 className="pf-t">{t('레인')}</h4>
                  <PillSelect label={t('레인')} value={c.laneId} options={config.lanes.map((l) => ({ id: l.id, label: l.name }))} onChange={(lid) => lid !== c.laneId && edit({ laneId: lid })} />
                </div>
              )}
            </Expandable>

            <Expandable title={t('이동 기록')} summary={t('{n}건', { n: hist.length })}>
              <ol className="hist2">
                {hist.map((e) => {
                  const d = describe(e, config)
                  return (
                    <li key={e.seq} className={d.reason ? 'r' : ''}>
                      <time>{fmtDateTime(e.at)}</time>
                      <span>{d.text}</span>
                      {d.reason && <em>{t('한도를 넘김: {why}', { why: d.reason })}</em>}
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
                toast(t('‘{title}’을 지웠어요', { title: snapshot.title }), { label: t('되돌리기'), run: () => void store.dispatch({ type: 'restored', id, snapshot, index }) })
              })
            }}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={String(confirmDel)} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.15 }}>
                {confirmDel ? t('한 번 더 누르면 지워져요') : t('카드 지우기')}
              </motion.span>
            </AnimatePresence>
          </button>
        </motion.div>
      </AnimatePresence>
    </motion.aside>
  )
}

function ResumeButton({ since, onClick }: { since: number; onClick: () => void }) {
  const elapsed = useElapsed(since)
  return (
    <button type="button" className="hold-btn resume" onClick={onClick}>
      {t('다시 시작')} <span>{elapsed}</span>
    </button>
  )
}
