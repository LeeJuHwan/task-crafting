import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { EMOJI_GROUPS } from './emojis'
import { t } from '../i18n'

export function EmojiPicker({ value, onChange, label, trigger, align = 'left' }: { value?: string; onChange: (v: string | undefined) => void; label: string; trigger?: ReactNode; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [tab, setTab] = useState(0)
  const wrap = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open])
  const items = useMemo(() => {
    const s = q.trim()
    if (!s) return EMOJI_GROUPS[tab].items
    const seen = new Set<string>()
    return EMOJI_GROUPS.flatMap((g) => g.items).filter(([e, k]) => !seen.has(e) && (k.toLowerCase().includes(s.toLowerCase()) || e === s) && seen.add(e))
  }, [q, tab])
  const pick = (v: string | undefined) => {
    onChange(v)
    setOpen(false)
    setQ('')
  }
  return (
    <div className="emo-pick" ref={wrap}>
      <button type="button" className={`emo-pick-btn ${value || trigger ? '' : 'empty'}`} aria-label={label} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {trigger ?? value ?? '＋'}
      </button>
      {open && (
        <div className={`emo-pop ${align === 'right' ? 'to-right' : ''}`} role="dialog" aria-label={label}>
          <input className="emo-q" autoFocus placeholder={t('검색')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('이모지 검색')} />
          {!q.trim() && (
            <div className="emo-tabs" role="tablist">
              {EMOJI_GROUPS.map((g, i) => (
                <button key={g.name} type="button" role="tab" aria-selected={tab === i} onClick={() => setTab(i)}>
                  {t(g.name)}
                </button>
              ))}
            </div>
          )}
          <div className="emo-grid" role="listbox" aria-label={label}>
            {items.map(([e, k]) => (
              <button key={e} type="button" role="option" aria-selected={value === e} title={k} onClick={() => pick(e)}>
                {e}
              </button>
            ))}
            {!items.length && <p className="emo-none">{t('찾는 이모지가 없어요.')}</p>}
          </div>
          <button type="button" className="none" aria-pressed={!value} onClick={() => pick(undefined)}>
            {t('없음')}
          </button>
        </div>
      )}
    </div>
  )
}
