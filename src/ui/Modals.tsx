import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { GlowField } from '@/components/ui/glow-field'
import { PillSelect } from '@/components/ui/pill-select'
import { PAPER, type Lane, type Mark, type Priority, type StickyColor } from '../domain/types'
import { PrioBadge } from './Priority'
import { useApp, type AskOptions, type HoldNote, type OverChoice, type OverOptions } from './context'
import { IconAlertTriangle } from '@tabler/icons-react'
import { useBoard } from '../store/boardStore'
import { colorOf, isBlocked, pendingAfter } from '../domain/marks'
import { daysSince } from '../domain/time'
import { t } from '../i18n'

export function Dialog({ onClose, className, labelledBy, label, children }: { onClose: () => void; className?: string; labelledBy?: string; label?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    const opener = document.activeElement as HTMLElement | null
    d?.showModal()
    return () => {
      d?.close()
      opener?.focus?.()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={`modal ${className ?? ''}`}
      aria-labelledby={labelledBy}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.preventDefault()
        onClose()
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      {children}
    </dialog>
  )
}

const KEYS: [string, string][] = [
  ['N', '작성하기'],
  ['/, ⌘ K', '할 일 찾기'],
  ['더블클릭', '칸에 바로 스티키 붙이기, 붙은 스티키는 제목 고치기'],
  ['Tab', '적는 중에 스티키 색 바꾸기'],
  ['Enter', '스티키 붙이기, 고른 스티키 상세 열기'],
  ['⌘ Enter', '빠르게 적고 바로 작업 중으로'],
  ['Space, 화살표', '키보드로 스티키 집어서 옮기기'],
  ['F2', '고른 스티키 제목 고치기'],
  ['Esc', '닫기, 선택 풀기'],
  ['?', '이 도움말'],
]

export function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <Dialog onClose={onClose} labelledBy="hp-t">
      <h3 id="hp-t">{t('단축키')}</h3>
      <dl className="keys">
        {KEYS.map(([k, d]) => (
          <div key={k}>
            <dt>
              <kbd>{t(k)}</kbd>
            </dt>
            <dd>{t(d)}</dd>
          </div>
        ))}
      </dl>
      <div className="acts">
        <button className="btn pri" type="button" onClick={onClose} autoFocus>
          {t('닫기')}
        </button>
      </div>
    </Dialog>
  )
}

export function ConfirmModal({ title, body, ok, danger, onDone }: { title: string; body: string; ok: string; danger?: boolean; onDone: (v: boolean) => void }) {
  return (
    <Dialog onClose={() => onDone(false)} labelledBy="cf-t">
      <h3 id="cf-t">{title}</h3>
      <p>{body}</p>
      <div className="acts">
        <button className="btn" type="button" onClick={() => onDone(false)} autoFocus>
          {t('취소')}
        </button>
        <button className={`btn ${danger ? 'danger-fill' : 'pri'}`} type="button" onClick={() => onDone(true)}>
          {ok}
        </button>
      </div>
    </Dialog>
  )
}

export function AskModal({ opts, onDone }: { opts: AskOptions; onDone: (v: string | null) => void }) {
  const [v, setV] = useState(opts.value ?? '')
  return (
    <Dialog onClose={() => onDone(null)} labelledBy="ask-t">
      <form
        method="dialog"
        className="ask-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (v.trim() || opts.optional) onDone(v.trim())
        }}
      >
        <h3 id="ask-t">{opts.title}</h3>
        {opts.body && <p id="ask-b">{opts.body}</p>}
        <label className="sr" htmlFor="ask-i">
          {opts.title}
        </label>
        <GlowField>
          <input id="ask-i" className="gf-inp" autoComplete="off" value={v} onChange={(e) => setV(e.target.value)} aria-describedby={opts.body ? 'ask-b' : undefined} autoFocus />
        </GlowField>
        {opts.suggestions && opts.suggestions.length > 0 && (
          <>
            <div className="sugg">
              <span className="sugg-k">{t('전에 쓴 것')}</span>
              {opts.suggestions.slice(0, 6).map((x) => (
                <button key={x} type="button" aria-pressed={v === x} onClick={() => setV(x)}>
                  {x}
                </button>
              ))}
            </div>
          </>
        )}
        <div className="acts">
          <button className="btn" type="button" onClick={() => onDone(null)}>
            {t('취소')}
          </button>
          <button className="btn pri" type="submit" disabled={!v.trim() && !opts.optional}>
            {opts.ok}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

export function CaptureModal({
  colors,
  marks,
  priorities,
  lanes,
  defaultLane,
  defaultMarks,
  onSubmit,
  onClose,
}: {
  colors: StickyColor[]
  marks: Mark[]
  priorities: Priority[]
  lanes: Lane[]
  defaultLane: string | null
  defaultMarks: string[]
  onSubmit: (titles: string[], colorId: string | null, marks: string[], startNow: boolean, priorityId: string | null, laneId: string | null) => void
  onClose: () => void
}) {
  const [text, setText] = useState('')
  const [colorId, setColorId] = useState<string | null>(null)
  const [picked, setPicked] = useState<string[]>(defaultMarks)
  const [prio, setPrio] = useState<string | null>(null)
  const [lane, setLane] = useState<string | null>(lanes.some((l) => l.id === defaultLane) ? defaultLane : null)
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  const order = [null, ...colors.map((c) => c.id)]
  const bg = colors.find((c) => c.id === colorId)?.color ?? PAPER
  const submit = (startNow: boolean) => lines.length && onSubmit(lines, colorId, picked, startNow, prio, lane)
  return (
    <Dialog onClose={onClose} className="capture" labelledBy="cap-t">
      <div className="cap-head">
        <h3 id="cap-t">{t('작성하기')}</h3>
      </div>
      <div className="cap-paper" style={{ background: bg }}>
        <textarea
          autoFocus
          className="cap-in"
          aria-labelledby="cap-t"
          rows={Math.min(8, Math.max(3, text.split('\n').length))}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Tab' && colors.length) {
              e.preventDefault()
              setColorId(order[(order.indexOf(colorId) + 1) % order.length])
            } else if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              submit(e.metaKey || e.ctrlKey)
            }
          }}
        />
      </div>

      <AnimatePresence initial={false}>
        {lines.length > 1 && (
          <motion.div className="cap-preview" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} aria-hidden="true">
            <div className="cap-stack">
              {lines.slice(0, 8).map((l, i) => (
                <motion.span key={i + l} style={{ background: bg, rotate: `${((i * 37) % 7) - 3}deg` }} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', bounce: 0.35, duration: 0.4, delay: i * 0.03 }}>
                  {l}
                </motion.span>
              ))}
              {lines.length > 8 && <em>+{lines.length - 8}</em>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {lanes.length > 0 && (
        <div className="cap-field">
          <span className="cap-label">{t('레인')}</span>
          <PillSelect label={t('레인')} value={lane ?? '__none'} options={[{ id: '__none', label: t('없음') }, ...lanes.map((l) => ({ id: l.id, label: l.name }))]} onChange={(id) => setLane(id === '__none' ? null : id)} />
        </div>
      )}
      {colors.length > 0 && (
        <div className="cap-field">
          <span className="cap-label">{t('색')}</span>
          <PillSelect label={t('스티키 색')} value={colorId ?? '__paper'} options={[{ id: '__paper', label: t('기본'), color: PAPER }, ...colors.map((c) => ({ id: c.id, label: c.name, color: c.color }))]} onChange={(id) => setColorId(id === '__paper' ? null : id)} />
        </div>
      )}
      {priorities.length > 0 && (
        <div className="cap-field">
          <span className="cap-label">{t('우선')}</span>
          <PillSelect label={t('우선순위')} value={prio ?? '__none'} options={[{ id: '__none', label: t('없음') }, ...priorities.map((x, i) => ({ id: x.id, label: <PrioBadge name={x.name} level={i} /> }))]} onChange={(id) => setPrio(id === '__none' ? null : id)} />
        </div>
      )}
      {marks.length > 0 && (
        <div className="cap-field">
          <span className="cap-label">{t('표시')}</span>
          <div>
            <PillSelect multi label={t('표시')} value={picked} options={marks.map((m) => ({ id: m.id, label: m.name }))} onChange={(id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))} />
          </div>
        </div>
      )}

      <div className="cap-foot">
        <span className="cap-keys">
          <kbd>Enter</kbd> {t('붙이기')} <kbd>⌘ Enter</kbd> {t('바로 시작')} <kbd>Shift Enter</kbd> {t('줄 바꾸기')}{colors.length > 0 && <><kbd>Tab</kbd> {t('색')}</>}
        </span>
        <button className="btn" type="button" disabled={!lines.length} onClick={() => submit(true)}>
          {t('바로 시작')}
        </button>
        <button className="btn pri" type="button" disabled={!lines.length} onClick={() => submit(false)}>
          {lines.length > 1 ? t('{n}장 붙이기', { n: lines.length }) : t('붙이기')}
        </button>
      </div>
    </Dialog>
  )
}

export function HoldNoteModal({ suggestions, initial, onDone }: { suggestions: string[]; initial: HoldNote; onDone: (v: HoldNote | null) => void }) {
  const [reason, setReason] = useState(initial.reason)
  const [hh, setHh] = useState(initial.minutes ? String(Math.floor(initial.minutes / 60) || '') : '')
  const [mm, setMm] = useState(initial.minutes ? String(initial.minutes % 60 || '') : '')
  const num = (v: string) => Math.max(0, Math.floor(Number(v) || 0))
  const [warn, setWarn] = useState('')
  const warnTimer = useRef(0)
  const digits = (v: string, max: number, set: (v: string) => void) => {
    if (!/^\d*$/.test(v) || Number(v) > max) {
      setWarn(/^\d*$/.test(v) ? t('{max} 이하로 넣어 주세요', { max }) : t('숫자만 넣어 주세요'))
      window.clearTimeout(warnTimer.current)
      warnTimer.current = window.setTimeout(() => setWarn(''), 1800)
      return
    }
    set(v.replace(/^0+(?=\d)/, ''))
  }
  const total = num(hh) * 60 + num(mm)
  const minutes = total > 0 ? total : null
  return (
    <Dialog onClose={() => onDone(null)} labelledBy="hold-t">
      <form
        method="dialog"
        className="ask-form"
        onSubmit={(e) => {
          e.preventDefault()
          onDone({ reason: reason.trim(), minutes })
        }}
      >
        <h3 id="hold-t">{t('홀딩 사유')}</h3>
        <label className="sr" htmlFor="hold-i">
          {t('사유')}
        </label>
        <GlowField>
          <input id="hold-i" className="gf-inp" autoComplete="off" placeholder={t('예: 긴급 문의')} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        </GlowField>
        {suggestions.length > 0 && (
          <div className="sugg">
            {suggestions.slice(0, 6).map((x) => (
              <button key={x} type="button" aria-pressed={reason === x} onClick={() => setReason(x)}>
                {x}
              </button>
            ))}
          </div>
        )}
        <div className="hold-time" role="group" aria-label={t('얼마나 걸렸나')}>
          <span className="sugg-k">{t('걸린 시간')}</span>
          <label>
            <input className="gf-inp" inputMode="numeric" autoComplete="off" value={hh} onChange={(e) => digits(e.target.value, 999, setHh)} aria-label={t('시간')} />
            {t('시간')}
          </label>
          <label>
            <input className="gf-inp" inputMode="numeric" autoComplete="off" value={mm} onChange={(e) => digits(e.target.value, 59, setMm)} aria-label={t('분')} />
            {t('분')}
          </label>
          <AnimatePresence>
            {warn && (
              <motion.span key={warn} className="hold-warn" role="status" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
                {warn}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        <div className="acts">
          <button className="btn" type="button" onClick={() => onDone(null)}>
            {t('취소')}
          </button>
          <button className="btn pri" type="submit">
            {t('저장')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

export function OverModal({ opts, onDone }: { opts: OverOptions; onDone: (v: OverChoice | null) => void }) {
  const { store } = useApp()
  const { state, config } = useBoard(store)
  const [pick, setPick] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const now = Date.now()
  const stuckOf = (id: string) => {
    const c = state.cards[id]
    if (config.statuses.find((s) => s.id === c.statusId)?.meaning === 'waiting') return c.waitingOn ? t('대기: {reason}', { reason: c.waitingOn }) : t('대기')
    const p = pendingAfter(c, state, config)
    if (p.length) return t('먼저: {name}', { name: p[0].title })
    if (isBlocked(c, config)) return t('막힘')
    return ''
  }
  const cards = opts.cardIds
    .map((id) => state.cards[id])
    .filter(Boolean)
    .map((c) => ({ c, stuck: stuckOf(c.id) }))
    .sort((a, b) => Number(!!b.stuck) - Number(!!a.stuck))
  return (
    <Dialog onClose={() => onDone(null)} labelledBy="over-t" className="over-dlg">
      <div className="over-head">
        <span className="over-ic" aria-hidden="true">
          <IconAlertTriangle size={18} stroke={2.2} />
        </span>
        <div>
          <h3 id="over-t">{t('업무 부하 위험')}</h3>
          <p>{opts.sub}</p>
        </div>
      </div>
      <span className="over-k">{opts.allowReason ? t('대신 할 일로 돌릴 일') : t('할 일로 돌릴 일')}</span>
      <ul className="over-list">
        {cards.map(({ c, stuck }) => (
          <li key={c.id}>
            <button type="button" aria-pressed={pick === c.id} onClick={() => setPick(pick === c.id ? null : c.id)}>
              <span className="swatch sm" style={{ background: colorOf(c, config) }} />
              <span className="t">{c.title}</span>
              {stuck && <span className="stuck">{stuck}</span>}
              <span className="d">{daysSince(c.enteredAt, now) ? t('{n}일째', { n: daysSince(c.enteredAt, now) }) : t('오늘')}</span>
            </button>
          </li>
        ))}
      </ul>
      {opts.allowReason && (
        <>
          <span className="over-k">{t('또는 이유를 남기고 그대로 넣기')}</span>
          <GlowField>
            <input className="gf-inp" placeholder={t('예: 장애 대응, 오늘 마감')} value={reason} onChange={(e) => setReason(e.target.value)} />
          </GlowField>
        </>
      )}
      <div className="acts">
        <button className="btn" type="button" onClick={() => onDone(null)}>
          {t('취소')}
        </button>
        {opts.allowReason && (
          <button className="btn" type="button" disabled={!reason.trim()} onClick={() => onDone({ reason: reason.trim() })}>
            {t('그대로 넣기')}
          </button>
        )}
        <button className="btn pri" type="button" disabled={!pick} onClick={() => pick && onDone({ swap: pick })}>
          {t('할 일로 돌리기')}
        </button>
      </div>
    </Dialog>
  )
}
