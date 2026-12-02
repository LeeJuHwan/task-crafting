import { meaningOf, parentIds } from '../src/domain/metrics'
import { dayStart, daysSince } from '../src/domain/time'
import { DEFAULT_WORK_HOURS } from '../src/domain/types'
import type { BoardStore } from '../src/store/boardStore'
import { t } from '../src/i18n'

export interface NotifyState {
  stuck: Record<string, number>
  retro: number
}

export interface NotifyOptions {
  stuck: boolean
  retro: boolean
}

const HOUR = 3_600_000

export function canNotify(): boolean {
  return typeof window.Notification === 'function'
}

export async function askPermission(): Promise<boolean> {
  if (!canNotify()) return false
  if (Notification.permission === 'granted') return true
  if (Notification.permission === 'denied') return false
  return (await Notification.requestPermission()) === 'granted'
}

function send(title: string, body: string, onClick: () => void) {
  if (!canNotify() || Notification.permission !== 'granted') return
  const n = new Notification(title, { body, silent: false })
  n.onclick = () => {
    window.focus()
    onClick()
    n.close()
  }
}

export function checkNotify(store: BoardStore, opts: NotifyOptions, seen: NotifyState, now: number, open: { card: (id: string) => void; board: () => void; retro: () => void }): boolean {
  const { config, state, events } = store.get()
  const wh = config.rules.workHours ?? DEFAULT_WORK_HOURS
  const day = dayStart(now)
  const wd = new Date(now).getDay()
  if (!wh.weekends && (wd === 0 || wd === 6)) return false
  const hour = (now - day) / HOUR
  let changed = false

  if (opts.stuck && hour >= wh.start && hour < wh.end) {
    const parents = parentIds(state)
    const limit = config.rules.remindAfterDays
    const fresh: { id: string; title: string; age: number; why: string }[] = []
    for (const c of Object.values(state.cards)) {
      if (parents.has(c.id) || meaningOf(config, c.statusId) !== 'waiting') continue
      const age = daysSince(c.enteredAt, now)
      if (age < limit || seen.stuck[c.id] === day) continue
      seen.stuck[c.id] = day
      changed = true
      fresh.push({ id: c.id, title: c.title, age, why: c.waitingOn.trim() || config.statuses.find((s) => s.id === c.statusId)?.name || '' })
    }
    fresh.sort((a, b) => b.age - a.age)
    if (fresh.length === 1) {
      const f = fresh[0]
      send(t('{n}일째 멈춘 일', { n: f.age }), f.why ? `${f.title}\n${f.why}` : f.title, () => open.card(f.id))
    } else if (fresh.length > 1) {
      const lines = fresh.slice(0, 3).map((f) => t('{title} ({n}일)', { title: f.title, n: f.age }))
      if (fresh.length > 3) lines.push(t('외 {n}장', { n: fresh.length - 3 }))
      send(t('멈춘 일 {n}장', { n: fresh.length }), lines.join('\n'), open.board)
    }
    for (const id of Object.keys(seen.stuck)) {
      if (!state.cards[id] || meaningOf(config, state.cards[id].statusId) !== 'waiting') {
        delete seen.stuck[id]
        changed = true
      }
    }
  }

  if (opts.retro && seen.retro !== day && hour >= wh.end - 0.5 && hour < wh.end + 3) {
    const noted = events.some((e) => e.type === 'dayNoted' && e.day === day && e.text.trim())
    seen.retro = day
    changed = true
    if (!noted) send(t('오늘 회고'), t('오늘 한 일을 돌아보고 내일 먼저 할 것을 남겨요.'), open.retro)
  }

  return changed
}
