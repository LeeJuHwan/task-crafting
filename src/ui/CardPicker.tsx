import { useEffect, useRef, useState } from 'react'
import { colorOf } from '../domain/marks'
import type { Card, Config } from '../domain/types'
import { t } from '../i18n'

export function CardPicker({ cards, config, label, onPick, onCreate }: { cards: Card[]; config: Config; label: string; onPick: (id: string) => void; onCreate?: (title: string) => void }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [hi, setHi] = useState(0)
  const wrap = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])
  const query = q.trim().toLowerCase()
  const list = cards.filter((c) => !query || c.title.toLowerCase().includes(query) || c.ref.toLowerCase().includes(query)).slice(0, 8)
  const canCreate = !!onCreate && !!q.trim()
  const total = list.length + (canCreate ? 1 : 0)
  const close = () => {
    setOpen(false)
    setQ('')
    setHi(0)
  }
  const choose = (i: number) => {
    if (i < list.length) onPick(list[i].id)
    else if (canCreate && onCreate) onCreate(q.trim())
    close()
  }
  return (
    <div className="picker" ref={wrap}>
      {!open ? (
        <button type="button" className="picker-btn" onClick={() => setOpen(true)}>
          + {label}
        </button>
      ) : (
        <div className="picker-pop">
          <input
            autoFocus
            className="picker-in"
            placeholder={t('제목이나 카드 ID로 찾기')}
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setHi(0)
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Escape') {
                e.stopPropagation()
                close()
              } else if (e.key === 'ArrowDown') {
                e.preventDefault()
                setHi((h) => Math.min(total - 1, h + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setHi((h) => Math.max(0, h - 1))
              } else if (e.key === 'Enter' && total) {
                e.preventDefault()
                choose(hi)
              }
            }}
          />
          <ul className="picker-list" role="listbox" aria-label={label}>
            {list.map((c, i) => (
              <li key={c.id} role="option" aria-selected={i === hi}>
                <button type="button" onMouseEnter={() => setHi(i)} onClick={() => choose(i)}>
                  <span className="swatch sm" style={{ background: colorOf(c, config) }} />
                  <span className="t">{c.title}</span>
                  <span className="st">{config.statuses.find((s) => s.id === c.statusId)?.name}</span>
                </button>
              </li>
            ))}
            {canCreate && (
              <li role="option" aria-selected={hi === list.length}>
                <button type="button" className="new" onMouseEnter={() => setHi(list.length)} onClick={() => choose(list.length)}>
                  {t('+ 새로 만들기 ‘{q}’', { q: q.trim() })}
                </button>
              </li>
            )}
            {!total && <li className="empty">{t('고를 스티키가 없어요')}</li>}
          </ul>
        </div>
      )}
    </div>
  )
}
