import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useApp } from './context'
import { t } from '../i18n'

function plain(text: string, open?: (link: string) => void): ReactNode[] {
  const out: ReactNode[] = []
  const re = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const target = m[1]
    out.push(
      <a key={m.index} className="internal-link" data-href={target} onClick={(e) => { e.preventDefault(); e.stopPropagation(); open?.(target) }}>
        {m[2] ?? target}
      </a>,
    )
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export function MemoField({ id, value, onChange, onCommit }: { id: string; value: string; onChange: (v: string) => void; onCommit: () => void }) {
  const { host } = useApp()
  const [editing, setEditing] = useState(false)
  const [q, setQ] = useState<{ text: string; start: number } | null>(null)
  const [hi, setHi] = useState(0)
  const ta = useRef<HTMLTextAreaElement>(null)
  const view = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (editing || !view.current || !host.renderMarkdown || !value.trim()) return
    const el = view.current
    return host.renderMarkdown(el, value)
  }, [editing, value, host])

  useEffect(() => {
    if (editing) ta.current?.focus()
  }, [editing])

  const names = useMemo(() => (q && host.noteNames ? host.noteNames() : []), [q, host])
  const hits = useMemo(() => {
    if (!q) return []
    const s = q.text.toLowerCase()
    return names.filter((n) => n.toLowerCase().includes(s)).slice(0, 8)
  }, [q, names])

  const sense = (el: HTMLTextAreaElement) => {
    const before = el.value.slice(0, el.selectionStart)
    const m = /\[\[([^\]\n]*)$/.exec(before)
    setQ(m ? { text: m[1], start: before.length - m[1].length } : null)
    setHi(0)
  }

  const pick = (name: string) => {
    const el = ta.current
    if (!el || !q) return
    const end = el.selectionStart
    const after = el.value.slice(end).startsWith(']]') ? el.value.slice(end + 2) : el.value.slice(end)
    const next = el.value.slice(0, q.start) + name + ']]' + after
    onChange(next)
    setQ(null)
    const caret = q.start + name.length + 2
    window.requestAnimationFrame(() => el.setSelectionRange(caret, caret))
  }

  if (!editing) {
    return (
      <div
        className={`memo-view ${value.trim() ? '' : 'empty'}`}
        role="button"
        tabIndex={0}
        aria-labelledby={`${id}-l`}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('a')) return
          setEditing(true)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            setEditing(true)
          }
        }}
      >
        {value.trim() ? host.renderMarkdown ? <div ref={view} className="memo-md markdown-rendered" /> : <div className="memo-md">{plain(value, host.openLink)}</div> : <span className="memo-ph">{t('메모를 적어요. [[로 노트를 연결해요.')}</span>}
      </div>
    )
  }

  return (
    <div className="memo-edit">
      <textarea
        ref={ta}
        id={id}
        className="gf-inp memo-in"
        rows={5}
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
          sense(e.currentTarget)
        }}
        onKeyUp={(e) => {
          if (!['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Tab'].includes(e.key)) sense(e.currentTarget)
        }}
        onClick={(e) => sense(e.currentTarget)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (hits.length) {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setHi((h) => (h + 1) % hits.length)
              return
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault()
              setHi((h) => (h - 1 + hits.length) % hits.length)
              return
            }
            if (e.key === 'Enter' || e.key === 'Tab') {
              e.preventDefault()
              pick(hits[hi])
              return
            }
          }
          if (e.key === 'Escape') {
            e.stopPropagation()
            if (q) setQ(null)
            else e.currentTarget.blur()
          }
        }}
        onBlur={() => {
          setQ(null)
          onCommit()
          setEditing(false)
        }}
      />
      {hits.length > 0 && (
        <ul className="memo-sugg" role="listbox">
          {hits.map((n, i) => (
            <li key={n} role="option" aria-selected={i === hi} onMouseDown={(e) => { e.preventDefault(); pick(n) }}>
              {n}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
