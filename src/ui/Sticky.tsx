import { HoldClock } from './HoldClock'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useRef, useState } from 'react'
import { isNeglected } from '../domain/metrics'
import { PrioBadge } from './Priority'
import { DoneCheck, MarkTags } from './Badges'
import type { Card, Mark, Meaning, Status, StickyColor } from '../domain/types'
import { daysSince, fmtDate } from '../domain/time'
import { t } from '../i18n'

export interface StickyInfo {
  bg: string
  marks: Mark[]
  pending: string[]
  dependents: number
  parentTitle?: string
  progress?: { done: number; total: number } | null
  overdue?: boolean
  priority?: { name: string; level: number }
}

interface ViewProps {
  compact?: boolean
  mini?: boolean
  card: Card
  info: StickyInfo
  meaning: Meaning
  rank?: number
  remindAfterDays: number
  now: number
  selected?: boolean
  picked?: boolean
  dim?: boolean
  overlay?: boolean
}

export function StickyView(p: ViewProps) {
  if (p.mini) {
    return (
      <div className={`sticky mini ${p.selected ? 'is-sel' : ''} ${p.dim ? 'dim' : ''} ${p.overlay ? 'is-overlay' : ''}`} style={{ background: p.info.bg, ['--tilt' as string]: `${tiltOf(p.card.id) * 2}deg` }} title={p.card.title}>
        {p.card.emoji && (
          <span className="emo-sticker" aria-label={t('이모지 {emoji}', { emoji: p.card.emoji ?? '' })}>
            {p.card.emoji}
          </span>
        )}
        <span className="st-title">{p.card.title}</span>
        {p.info.marks.length > 0 && (
          <span className="mini-marks">
            {p.info.marks.map((m) => (
              <span key={m.id} className={`mini-mark m-${m.meaning}`} title={m.name} aria-label={m.name}>
                {m.emoji || m.name.slice(0, 1)}
              </span>
            ))}
          </span>
        )}
        {p.meaning === 'waiting' ? (
          <span className="mini-wait">
            <span className="mw-on">{p.card.waitingOn}</span>
            <span className="mw-age">{daysSince(p.card.enteredAt, p.now) === 0 ? t('오늘') : t('{n}일@short', { n: daysSince(p.card.enteredAt, p.now) })}</span>
          </span>
        ) : (
          <DoneCheck className="mini-chk" />
        )}
      </div>
    )
  }
  if (p.compact) {
    const age = daysSince(p.card.enteredAt, p.now)
    return (
      <div className={`sticky compact ${p.selected ? 'is-sel' : ''} ${p.dim ? 'dim' : ''} ${p.overlay ? 'is-overlay' : ''}`} style={{ background: p.info.bg }}>
        {p.info.priority && <PrioBadge name={p.info.priority.name} level={p.info.priority.level} />}
        <span className="st-title">{p.card.title}</span>
        <span className="age">{age === 0 ? t('오늘') : t('{n}일@short', { n: age })}</span>
      </div>
    )
  }
  const age = daysSince(p.card.enteredAt, p.now)
  const neglected = isNeglected(p.meaning, age, p.remindAfterDays)
  const blocked = p.meaning !== 'done' && (p.info.pending.length > 0 || p.info.marks.some((m) => m.meaning === 'blocked'))
  const cls = ['sticky', p.meaning === 'done' && 'is-done', p.selected && 'is-sel', p.picked && 'is-picked', p.overlay && 'is-overlay', p.dim && 'dim', blocked && 'is-blocked', neglected && p.meaning !== 'done' && 'is-old'].filter(Boolean).join(' ')
  const due = p.card.due ? p.card.due.slice(5).replace('-', '/') : ''
  const key =
    p.meaning === 'done'
      ? ''
      : p.info.overdue
        ? { t: t('마감 지남 {date}', { date: due }), c: 'warn' }
        : p.meaning === 'waiting' && p.card.waitingOn
          ? { t: p.card.waitingOn, c: '' }
          : p.info.pending.length
            ? { t: p.info.pending.length > 1 ? t('먼저: {name} 외 {n}', { name: p.info.pending[0], n: p.info.pending.length - 1 }) : t('먼저: {name}', { name: p.info.pending[0] }), c: '' }
            : p.card.blocking
              ? { t: t('{name} 대기 중', { name: p.card.blocking }), c: 'dark' }
              : p.info.progress
                ? { t: t('하위 {n}/{total}', { n: p.info.progress.done, total: p.info.progress.total }), c: '' }
                : due
                  ? { t: t('마감 {date}', { date: due }), c: '' }
                  : ''
  const details = stickyDetails(p.card, p.info).join('\n')
  return (
    <div className={cls} style={{ background: p.info.bg, ['--tilt' as string]: `${tiltOf(p.card.id)}deg` }}>
      {p.card.emoji && (
        <span className="emo-sticker" aria-label={t('이모지 {emoji}', { emoji: p.card.emoji ?? '' })}>
          {p.card.emoji}
        </span>
      )}
      {p.rank != null && p.meaning !== 'active' && (
        <motion.span key={p.rank} className={`rank ${p.rank === 1 ? 'first' : ''}`} aria-hidden="true" initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }}>
          {p.rank}
        </motion.span>
      )}
      {(p.info.priority || p.info.parentTitle || p.card.ref) && (
        <div className="st-top">
          {p.info.priority && <PrioBadge name={p.info.priority.name} level={p.info.priority.level} />}
          <span className="parent">{p.info.parentTitle}</span>
          {p.card.ref && <span className="ref">{p.card.ref}</span>}
        </div>
      )}
      <div className="st-title">{p.card.title}</div>
      <MarkTags marks={p.info.marks} />
      {key && key.c === 'warn' && <div className="st-due">{key.t}</div>}
      <div className="st-foot">
        {p.meaning === 'done' && p.card.doneAt ? (
          <span className="done-at">
            <DoneCheck /> {fmtDate(p.card.doneAt)}
          </span>
        ) : (
          <span className={neglected ? 'old' : ''}>{age === 0 ? t('오늘') : neglected ? t('{n}일째', { n: age }) : t('{n}일@short', { n: age })}</span>
        )}
        {p.card.interrupts > 0 && (
          <span className="st-dots" aria-label={t('다른 업무로 홀딩된 횟수 {n}', { n: p.card.interrupts })}>
            {p.card.interrupts > 3 ? (
              <>
                <i />
                <b>{p.card.interrupts}</b>
              </>
            ) : (
              Array.from({ length: p.card.interrupts }).map((_, i) => <i key={i} />)
            )}
          </span>
        )}
        {p.card.holdSince != null && <HoldClock since={p.card.holdSince} label={t('홀딩 중')} />}
        {key && key.c !== 'warn' && <span className={`key ${key.c}`}>{key.t}</span>}
      </div>
      {details && <span className="sr">{details}</span>}
    </div>
  )
}

function stickyDetails(card: Card, info: StickyInfo): string[] {
  return [
    info.priority && t('우선순위: {name}', { name: info.priority.name }),
    info.parentTitle && t('상위 업무: {name}', { name: info.parentTitle }),
    card.ref && t('카드 ID: {ref}', { ref: card.ref }),
    info.marks.length > 0 && t('표시: {names}', { names: info.marks.map((m) => m.name).join(', ') }),
    info.pending.length > 0 && t('먼저 끝나야 하는 일: {names}', { names: info.pending.join(', ') }),
    info.dependents > 0 && t('이 일을 기다리는 일 {n}', { n: info.dependents }),
    card.waitingOn && t('기다리는 것: {reason}', { reason: card.waitingOn }),
    card.blocking && t('나를 기다리는 사람: {name}', { name: card.blocking }),
    card.interrupts > 0 && t('다른 업무로 홀딩된 횟수 {n}', { n: card.interrupts }),
  ].filter((x): x is string => !!x)
}

function tiltOf(id: string): number {
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0
  return ((Math.abs(h) % 7) - 3) * 0.45
}

export function WritingSticky(props: {
  initial?: string
  bg: string
  colorName?: string
  onCycle?: () => void
  onSubmit: (text: string) => void
  onCancel: () => void
  label: string
  hint?: string
}) {
  const [text, setText] = useState(props.initial ?? '')
  const labelId = useId()
  const ref = useRef<HTMLTextAreaElement>(null)
  const done = useRef(false)
  useEffect(() => {
    const t = ref.current
    if (!t) return
    t.focus()
    t.setSelectionRange(t.value.length, t.value.length)
  }, [])
  const finish = (save: boolean) => {
    if (done.current) return
    done.current = true
    const v = text.trim()
    if (save && v) props.onSubmit(v)
    else props.onCancel()
  }
  return (
    <div className="sticky writing" style={{ background: props.bg }}>
      <span className="sr" id={labelId}>
        {props.label}
      </span>
      <textarea
        ref={ref}
        className="st-input"
        rows={1}
        aria-labelledby={labelId}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            finish(true)
          } else if (e.key === 'Escape') {
            e.preventDefault()
            finish(false)
          } else if (e.key === 'Tab' && props.onCycle) {
            e.preventDefault()
            props.onCycle()
          }
        }}
      />
      <div className="st-meta">
        {props.colorName && <span>{props.colorName}</span>}
        {props.hint && <span>{props.hint}</span>}
      </div>
    </div>
  )
}

export interface StickyProps extends ViewProps {
  statuses: Status[]
  colors: StickyColor[]
  allMarks: Mark[]
  onPick: () => void
  onOpen: () => void
  onMove: (statusId: string) => void
  onColor: (colorId: string | null) => void
  onToggleMark: (markId: string) => void
  onInterrupt: () => void
  editing: boolean
  onEdit: () => void
  onEditDone: (title: string | null) => void
}

export function Sticky(props: StickyProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.card.id, disabled: props.editing })
  const [tip, setTip] = useState(false)
  const [below, setBelow] = useState(false)
  const timer = useRef<number | null>(null)
  if (props.editing) {
    return (
      <div ref={setNodeRef}>
        <WritingSticky initial={props.card.title} bg={props.info.bg} label={t('스티키 고치기')} onSubmit={(v) => props.onEditDone(v)} onCancel={() => props.onEditDone(null)} />
      </div>
    )
  }
  const lines = stickyDetails(props.card, props.info)
  const leave = () => {
    if (timer.current) window.clearTimeout(timer.current)
    setTip(false)
  }
  return (
    <div className="sticky-wrap">
      <AnimatePresence>
        {tip && lines.length > 0 && !isDragging && (
          <motion.div
            className={`st-tip ${below ? 'below' : ''}`}
            role="tooltip"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.14 } }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
          >
            {lines.map((l) => (
              <span key={l}>{l}</span>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      <div
        ref={setNodeRef}
        data-card={props.card.id}
        style={{ transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.3 : undefined }}
        {...attributes}
        {...listeners}
        aria-roledescription={t('스티키')}
        aria-describedby="dnd-help"
        onMouseEnter={(e) => {
          setBelow(e.currentTarget.getBoundingClientRect().top < 170 + lines.length * 22)
          if (timer.current) window.clearTimeout(timer.current)
          timer.current = window.setTimeout(() => setTip(true), 420)
        }}
        onMouseLeave={leave}
        onPointerDown={(e) => {
          leave()
          listeners?.onPointerDown?.(e)
        }}
        onClick={(e) => {
          e.stopPropagation()
          props.onPick()
        }}
        onDoubleClick={(e) => {
          e.stopPropagation()
          props.onEdit()
        }}
        onKeyDown={(e) => {
          listeners?.onKeyDown?.(e)
          if (e.defaultPrevented) return
          if (e.key === 'Enter') props.onOpen()
          if (e.key === 'F2') props.onEdit()
        }}
      >
        <StickyView {...props} />
      </div>
    </div>
  )
}
