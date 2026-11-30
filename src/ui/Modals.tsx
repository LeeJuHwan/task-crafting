import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { GlowField } from '@/components/ui/glow-field'
import { PillSelect } from '@/components/ui/pill-select'
import { PAPER, type Mark, type Priority, type StickyColor } from '../domain/types'
import { PrioBadge } from './Priority'
import type { AskOptions } from './context'

/** 네이티브 <dialog>: 포커스 가두기, 배경 inert, Esc 닫기를 브라우저가 처리한다. 닫으면 열기 전 포커스로 돌아간다. */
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
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      {children}
    </dialog>
  )
}

const KEYS: [string, string][] = [
  ['N', '작성하기'],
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
      <h3 id="hp-t">단축키</h3>
      <dl className="keys">
        {KEYS.map(([k, d]) => (
          <div key={k}>
            <dt>
              <kbd>{k}</kbd>
            </dt>
            <dd>{d}</dd>
          </div>
        ))}
      </dl>
      <div className="acts">
        <button className="btn pri" type="button" onClick={onClose} autoFocus>
          닫기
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
          취소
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
          if (v.trim()) onDone(v.trim())
        }}
      >
        <h3 id="ask-t">{opts.title}</h3>
        <p id="ask-b">{opts.body}</p>
        <label className="sr" htmlFor="ask-i">
          {opts.title}
        </label>
        <GlowField>
          <input id="ask-i" className="gf-inp" autoComplete="off" value={v} onChange={(e) => setV(e.target.value)} aria-describedby="ask-b" autoFocus />
        </GlowField>
        {opts.suggestions && opts.suggestions.length > 0 && (
          <>
            <div className="sugg" role="group" aria-label="전에 쓴 값">
              <span className="sugg-k">전에 쓴 것</span>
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
            취소
          </button>
          <button className="btn pri" type="submit" disabled={!v.trim()}>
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
  defaultMarks,
  queueName,
  onSubmit,
  onClose,
}: {
  colors: StickyColor[]
  marks: Mark[]
  priorities: Priority[]
  defaultMarks: string[]
  queueName: string
  onSubmit: (titles: string[], colorId: string | null, marks: string[], startNow: boolean, priorityId: string | null) => void
  onClose: () => void
}) {
  const [text, setText] = useState('')
  const [colorId, setColorId] = useState<string | null>(null)
  const [picked, setPicked] = useState<string[]>(defaultMarks)
  const [prio, setPrio] = useState<string | null>(null)
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  const order = [null, ...colors.map((c) => c.id)]
  const bg = colors.find((c) => c.id === colorId)?.color ?? PAPER
  const submit = (startNow: boolean) => lines.length && onSubmit(lines, colorId, picked, startNow, prio)
  return (
    <Dialog onClose={onClose} className="capture" labelledBy="cap-t">
      <div className="cap-head">
        <h3 id="cap-t">작성하기</h3>
        <span>{lines.length > 1 ? `스티키 ${lines.length}장이 ${queueName} 맨 아래에 붙어요` : `${queueName} 맨 아래에 붙어요`}</span>
      </div>
      <div className="cap-paper" style={{ background: bg }}>
        <textarea
          autoFocus
          className="cap-in"
          aria-label="적을 일. 한 줄에 하나씩, 여러 줄이면 줄마다 스티키가 돼요"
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
        <span className="cap-tip">한 줄에 하나씩 적어요. 여러 줄을 붙여 넣으면 줄마다 스티키가 돼요.</span>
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

      {colors.length > 0 && (
        <div className="cap-field">
          <span className="cap-label">색</span>
          <PillSelect label="스티키 색" value={colorId ?? '__paper'} options={[{ id: '__paper', label: '기본', color: PAPER }, ...colors.map((c) => ({ id: c.id, label: c.name, color: c.color }))]} onChange={(id) => setColorId(id === '__paper' ? null : id)} />
        </div>
      )}
      {priorities.length > 0 && (
        <div className="cap-field">
          <span className="cap-label">우선</span>
          <PillSelect label="우선순위" value={prio ?? '__none'} options={[{ id: '__none', label: '없음' }, ...priorities.map((x, i) => ({ id: x.id, label: <PrioBadge name={x.name} level={i} /> }))]} onChange={(id) => setPrio(id === '__none' ? null : id)} />
        </div>
      )}
      {marks.length > 0 && (
        <div className="cap-field">
          <span className="cap-label">표시</span>
          <div>
            <PillSelect multi label="표시" value={picked} options={marks.map((m) => ({ id: m.id, label: m.name }))} onChange={(id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))} />
            {defaultMarks.length > 0 && <span className="cap-note">진행 중인 일이 있어서 미리 골라 뒀어요</span>}
          </div>
        </div>
      )}

      <div className="cap-foot">
        <span className="cap-keys">
          <kbd>Enter</kbd> 붙이기 <kbd>⌘ Enter</kbd> 바로 시작 <kbd>Shift Enter</kbd> 줄 바꾸기{colors.length > 0 && <><kbd>Tab</kbd> 색</>}
        </span>
        <button className="btn" type="button" disabled={!lines.length} onClick={() => submit(true)}>
          바로 시작
        </button>
        <button className="btn pri" type="button" disabled={!lines.length} onClick={() => submit(false)}>
          {lines.length > 1 ? `${lines.length}장 붙이기` : '붙이기'}
        </button>
      </div>
    </Dialog>
  )
}
