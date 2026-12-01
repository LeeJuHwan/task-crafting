import { useEffect, useRef, useState } from 'react'
import { EMOJIS } from './emojis'

export function EmojiPicker({ value, onChange, label }: { value?: string; onChange: (v: string | undefined) => void; label: string }) {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open])
  const pick = (v: string | undefined) => {
    onChange(v)
    setOpen(false)
  }
  return (
    <div className="emo-pick" ref={wrap}>
      <button type="button" className={`emo-pick-btn ${value ? '' : 'empty'}`} aria-label={label} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {value ?? '＋'}
      </button>
      {open && (
        <div className="emo-pop" role="listbox" aria-label={label}>
          {EMOJIS.map((x) => (
            <button key={x} type="button" role="option" aria-selected={value === x} onClick={() => pick(x)}>
              {x}
            </button>
          ))}
          <button type="button" role="option" aria-selected={!value} className="none" onClick={() => pick(undefined)}>
            없음
          </button>
        </div>
      )}
    </div>
  )
}
