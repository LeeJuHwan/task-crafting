import { IconArchive, IconSearch } from '@tabler/icons-react'
import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { Card, Config } from '../domain/types'
import { fmtDate } from '../domain/time'
import { useBoard } from '../store/boardStore'
import { t } from '../i18n'
import { useApp } from './context'
import { Dialog } from './Modals'

const LIMIT = 50

interface Hit {
  card: Card
  inTitle: boolean
  snippet: string
}

const nfc = (s: string) => s.normalize('NFC')
const norm = (s: string) => s.toLowerCase()

/** A short piece of the memo around the first match, so the reader sees why it matched. */
function snippetOf(note: string, at: number, len: number): string {
  const flat = note.replace(/\s+/g, ' ')
  const start = Math.max(0, at - 24)
  const end = Math.min(flat.length, at + len + 48)
  return (start > 0 ? '…' : '') + flat.slice(start, end) + (end < flat.length ? '…' : '')
}

function findCards(cards: Card[], config: Config, query: string): Hit[] {
  const q = norm(nfc(query.trim()))
  if (!q) return []
  const doneIds = new Set(config.statuses.filter((s) => s.meaning === 'done').map((s) => s.id))
  const hits: Hit[] = []
  for (const card of cards) {
    const inTitle = norm(nfc(card.title)).includes(q)
    const flatNote = nfc(card.note ?? '').replace(/\s+/g, ' ')
    const at = norm(flatNote).indexOf(q)
    if (!inTitle && at < 0) continue
    hits.push({ card, inTitle, snippet: at >= 0 ? snippetOf(flatNote, at, q.length) : '' })
  }
  // Title matches first, then open work before finished work, then the most recently touched.
  return hits.sort((a, b) => Number(b.inTitle) - Number(a.inTitle) || Number(doneIds.has(a.card.statusId)) - Number(doneIds.has(b.card.statusId)) || (b.card.doneAt ?? b.card.enteredAt) - (a.card.doneAt ?? a.card.enteredAt))
}

function Mark({ text: raw, q: rawQ }: { text: string; q: string }) {
  const text = nfc(raw)
  const q = nfc(rawQ.trim())
  const i = norm(text).indexOf(norm(q))
  if (!q || i < 0) return <>{text}</>
  const n = q.length
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + n)}</mark>
      {text.slice(i + n)}
    </>
  )
}

export function SearchModal({ onClose, onPick }: { onClose: () => void; onPick: (id: string) => void }) {
  const { store } = useApp()
  const { state, config } = useBoard(store)
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLUListElement>(null)
  const all = useMemo(() => findCards(Object.values(state.cards), config, q), [state.cards, config, q])
  const hits = all.slice(0, LIMIT)

  const pick = (id: string) => {
    onClose()
    onPick(id)
  }
  const moveTo = (i: number) => {
    setActive(i)
    listRef.current?.children[i]?.scrollIntoView({ block: 'nearest' })
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'ArrowDown' && hits.length) {
      e.preventDefault()
      moveTo((active + 1) % hits.length)
    } else if (e.key === 'ArrowUp' && hits.length) {
      e.preventDefault()
      moveTo((active - 1 + hits.length) % hits.length)
    } else if (e.key === 'Enter' && hits[active]) {
      e.preventDefault()
      pick(hits[active].card.id)
    }
  }

  const statusOf = (c: Card) => config.statuses.find((s) => s.id === c.statusId)
  const laneOf = (c: Card) => config.lanes.find((l) => l.id === c.laneId)
  const optId = (i: number) => `srch-o-${i}`

  return (
    <Dialog onClose={onClose} className="search" label={t('할 일 찾기')}>
      <div className="srch-box">
        <IconSearch size={18} stroke={2} aria-hidden="true" className="srch-ic" />
        <input
          className="srch-inp"
          autoFocus
          value={q}
          placeholder={t('제목이나 메모로 찾기')}
          onChange={(e) => {
            setQ(e.target.value)
            setActive(0)
          }}
          onKeyDown={onKey}
          role="combobox"
          aria-expanded={hits.length > 0}
          aria-controls="srch-list"
          aria-activedescendant={hits[active] ? optId(active) : undefined}
          aria-label={t('할 일 찾기')}
          spellCheck={false}
        />
        <kbd className="srch-esc">Esc</kbd>
      </div>
      {q.trim() ? (
        hits.length ? (
          <>
            <ul className="srch-list" id="srch-list" role="listbox" ref={listRef} aria-label={t('찾은 할 일')}>
              {hits.map((h, i) => {
                const st = statusOf(h.card)
                const lane = laneOf(h.card)
                return (
                  <li key={h.card.id} id={optId(i)} role="option" aria-selected={i === active} onMouseMove={() => i !== active && setActive(i)} onClick={() => pick(h.card.id)}>
                    <span className="srch-t">
                      {h.card.emoji && <span aria-hidden="true">{h.card.emoji} </span>}
                      <Mark text={h.card.title || t('제목 없음')} q={q} />
                    </span>
                    {h.snippet && (
                      <span className="srch-n">
                        <Mark text={h.snippet} q={q} />
                      </span>
                    )}
                    <span className="srch-m">
                      <span className="srch-st">
                        <i className="st-dot" style={st?.color ? { background: st.color } : undefined} aria-hidden="true" />
                        {st?.name ?? t('알 수 없는 상태')}
                      </span>
                      {lane && (
                        <span className={`srch-ln ${lane.archived ? 'arc' : ''}`}>
                          {lane.archived && <IconArchive size={12} stroke={2} aria-hidden="true" />}
                          {lane.name || t('이름 없음')}
                          {lane.archived && <span className="sr-only"> ({t('보관함')})</span>}
                        </span>
                      )}
                      {h.card.doneAt && st?.meaning === 'done' && <span className="srch-d">{t('{date} 끝냄', { date: fmtDate(h.card.doneAt) })}</span>}
                    </span>
                  </li>
                )
              })}
            </ul>
            <p className="srch-foot" role="status">
              {all.length > LIMIT ? t('{n}개 중 앞의 {m}개만 보여요. 더 좁혀서 찾아 보세요.', { n: all.length, m: LIMIT }) : t('{n}개 찾았어요', { n: all.length })}
            </p>
          </>
        ) : (
          <p className="srch-empty" role="status">
            {t('‘{q}’에 맞는 할 일이 없어요', { q: q.trim() })}
          </p>
        )
      ) : (
        <p className="srch-empty">{t('끝낸 지 오래된 카드와 보관한 레인의 카드도 찾아요.')}</p>
      )}
    </Dialog>
  )
}
