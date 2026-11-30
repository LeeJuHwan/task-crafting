import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform, type MotionStyle } from 'motion/react'
import { useEffect, useId, useRef, useState } from 'react'
import { isNeglected } from '../domain/metrics'
import { PrioBadge } from './Priority'
import type { Card, Mark, Meaning, Status, StickyColor } from '../domain/types'
import { daysSince, fmtDate } from '../domain/time'

/** 스티키 하나를 그리는 데 필요한, 보드가 미리 계산한 정보 */
export interface StickyInfo {
  bg: string
  marks: Mark[]
  /** 아직 안 끝난 선행 작업 제목 */
  pending: string[]
  /** 이 일을 기다리는 다른 스티키 수 */
  dependents: number
  /** 표제 카드 제목 (이 카드가 하위 카드일 때) */
  parentTitle?: string
  /** 하위 카드 진행 상태 (이 카드가 표제일 때) */
  progress?: { done: number; total: number } | null
  overdue?: boolean
  /** 우선순위 등급 (level 0이 가장 급함) */
  priority?: { name: string; level: number }
}

interface ViewProps {
  /** 백로그처럼 많이 쌓이는 칸에서 쓰는 한 줄 카드 */
  compact?: boolean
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
  /** 한도를 넘쳐 한도선 아래에 놓인 스티키 */
  spill?: boolean
}

export function StickyView(p: ViewProps) {
  if (p.compact) {
    const age = daysSince(p.card.enteredAt, p.now)
    return (
      <div className={`sticky compact ${p.selected ? 'is-sel' : ''} ${p.dim ? 'dim' : ''} ${p.overlay ? 'is-overlay' : ''}`} style={{ background: p.info.bg }}>
        {p.info.priority && <PrioBadge name={p.info.priority.name} level={p.info.priority.level} />}
        <span className="st-title">{p.card.title}</span>
        <span className="age">{age === 0 ? '오늘' : `${age}일`}</span>
      </div>
    )
  }
  const age = daysSince(p.card.enteredAt, p.now)
  const neglected = isNeglected(p.meaning, age, p.remindAfterDays)
  const blocked = p.meaning !== 'done' && (p.info.pending.length > 0 || p.info.marks.some((m) => m.meaning === 'blocked'))
  const unplanned = p.info.marks.some((m) => m.meaning === 'unplanned')
  const cls = ['sticky', p.meaning === 'done' && 'is-done', p.selected && 'is-sel', p.picked && 'is-picked', p.overlay && 'is-overlay', p.dim && 'dim', blocked && 'is-blocked', p.spill && 'is-spill'].filter(Boolean).join(' ')
  // 한 줄 정보: 가장 중요한 것 하나만 오른쪽에 보여 준다
  const due = p.card.due ? p.card.due.slice(5).replace('-', '/') : ''
  const key =
    p.meaning === 'done'
      ? ''
      : p.info.overdue
        ? { t: `마감 지남 ${due}`, c: 'warn' }
        : p.meaning === 'waiting' && p.card.waitingOn
          ? { t: p.card.waitingOn, c: '' }
          : p.info.pending.length
            ? { t: `${p.info.pending[0]} 먼저`, c: '' }
            : p.card.blocking
              ? { t: `${p.card.blocking} 대기 중`, c: 'dark' }
              : p.info.progress
                ? { t: `하위 ${p.info.progress.done}/${p.info.progress.total}`, c: '' }
                : due
                  ? { t: `마감 ${due}`, c: '' }
                  : unplanned
                    ? { t: '계획에 없던 업무', c: '' }
                    : ''
  const details = stickyDetails(p.card, p.info).join('\n')
  return (
    <div className={cls} style={{ background: p.info.bg, ['--tilt' as string]: `${tiltOf(p.card.id)}deg` }}>
      {p.rank != null && p.meaning !== 'active' && (
        <motion.span key={p.rank} className={`rank ${p.rank === 1 ? 'first' : ''}`} aria-hidden="true" initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }}>
          {p.rank}
        </motion.span>
      )}
      {(p.info.priority || p.info.parentTitle || p.card.ref || (p.rank === 1 && p.meaning === 'queue')) && (
        <div className="st-top">
          {p.info.priority && <PrioBadge name={p.info.priority.name} level={p.info.priority.level} />}
          {p.rank === 1 && p.meaning === 'queue' ? <span className="up-next">다음에 시작</span> : <span className="parent">{p.info.parentTitle}</span>}
          {p.card.ref && <span className="ref">{p.card.ref}</span>}
        </div>
      )}
      <div className="st-title">{p.card.title}</div>
      <div className="st-foot">
        {p.meaning === 'done' && p.card.doneAt ? (
          <span>{fmtDate(p.card.doneAt)} 끝냄</span>
        ) : (
          <span className={neglected ? 'old' : ''}>{age === 0 ? '오늘' : neglected ? `${age}일째` : `${age}일`}</span>
        )}
        {p.card.interrupts > 0 && (
          <span className="st-dots" aria-label={`다른 업무로 홀딩된 횟수 ${p.card.interrupts}`}>
            {Array.from({ length: Math.min(p.card.interrupts, 5) }).map((_, i) => (
              <i key={i} />
            ))}
          </span>
        )}
        {key && <span className={`key ${key.c}`}>{key.t}</span>}
      </div>
      {details && <span className="sr">{details}</span>}
    </div>
  )
}

/** 스티키에 마우스를 올리면 보여 줄 자세한 내용 */
function stickyDetails(card: Card, info: StickyInfo): string[] {
  return [
    info.priority && `우선순위: ${info.priority.name}`,
    info.parentTitle && `상위 업무: ${info.parentTitle}`,
    card.ref && `카드 ID: ${card.ref}`,
    info.marks.length > 0 && `표시: ${info.marks.map((m) => m.name).join(', ')}`,
    info.pending.length > 0 && `먼저 끝나야 하는 일: ${info.pending.join(', ')}`,
    info.dependents > 0 && `이 일을 기다리는 일 ${info.dependents}`,
    card.waitingOn && `기다리는 것: ${card.waitingOn}`,
    card.blocking && `나를 기다리는 사람: ${card.blocking}`,
    card.interrupts > 0 && `다른 업무로 홀딩된 횟수 ${card.interrupts}`,
  ].filter((x): x is string => !!x)
}

/** 스티키마다 조금씩 다른 기울기. 같은 카드는 늘 같은 각도 */
function tiltOf(id: string): number {
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0
  return ((Math.abs(h) % 7) - 3) * 0.45
}

/** 보드 위에서 바로 적는 스티키. Tab으로 스티키 색을 돌린다. */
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
  const timer = useRef<number | null>(null)
  const tipX = useMotionValue(0)
  const tipRot = useSpring(useTransform(tipX, [-90, 90], [-7, 7]), { stiffness: 120, damping: 12 })
  const tipShift = useSpring(useTransform(tipX, [-90, 90], [-14, 14]), { stiffness: 120, damping: 12 })
  // Aceternity 3D Card: 마우스 쪽으로 종이가 살짝 기울고 빛이 따라온다. 값은 CSS 변수로 스티키에 넘긴다
  const rx = useMotionValue('0deg')
  const ry = useMotionValue('0deg')
  const gx = useMotionValue('50%')
  const gy = useMotionValue('50%')
  if (props.editing) {
    return (
      <div ref={setNodeRef}>
        <WritingSticky initial={props.card.title} bg={props.info.bg} label="스티키 고치기" hint="Enter 저장, Esc 취소" onSubmit={(t) => props.onEditDone(t)} onCancel={() => props.onEditDone(null)} />
      </div>
    )
  }
  const lines = stickyDetails(props.card, props.info)
  const leave = () => {
    if (timer.current) window.clearTimeout(timer.current)
    setTip(false)
    rx.set('0deg')
    ry.set('0deg')
  }
  return (
    <div className="sticky-wrap">
      <AnimatePresence>
        {tip && lines.length > 0 && !isDragging && (
          <motion.div
            className="st-tip"
            role="tooltip"
            initial={{ opacity: 0, y: 12, scale: 0.7 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 260, damping: 14 } }}
            exit={{ opacity: 0, y: 8, scale: 0.8, transition: { duration: 0.12 } }}
            style={{ rotate: tipRot, x: tipShift }}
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
        aria-roledescription="스티키"
        aria-describedby="dnd-help"
        onMouseEnter={() => {
          if (timer.current) window.clearTimeout(timer.current)
          timer.current = window.setTimeout(() => setTip(true), 420)
        }}
        onMouseMove={(e) => {
          // Aceternity 3D Card: 마우스 쪽으로 종이가 살짝 기운다
          const el = e.currentTarget
          const b = el.getBoundingClientRect()
          const px = (e.clientX - b.left) / b.width - 0.5
          const py = (e.clientY - b.top) / b.height - 0.5
          rx.set(`${(-py * 9).toFixed(2)}deg`)
          ry.set(`${(px * 11).toFixed(2)}deg`)
          gx.set(`${((px + 0.5) * 100).toFixed(0)}%`)
          gy.set(`${((py + 0.5) * 100).toFixed(0)}%`)
          tipX.set(e.clientX - (b.left + b.width / 2))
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
        <motion.div style={{ '--rx': rx, '--ry': ry, '--gx': gx, '--gy': gy } as MotionStyle}>
          <StickyView {...props} />
        </motion.div>
      </div>
    </div>
  )
}
