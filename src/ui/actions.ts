import { expediteIds, isExpedite, meaningOf, wipIds } from '../domain/metrics'
import { uid } from '../store/boardStore'
import { ALL, groupOfCard, scoped, waitReasons, type Scope } from '../domain/scope'
import { holdsOf } from '../domain/tracking'
import { eul } from '../domain/josa'
import { useApp } from './context'
import { t } from '../i18n'

export function useActions() {
  const { store, ask, askOver, askHoldNote, toast, shakeActive } = useApp()

  async function move(id: string, to: string, index?: number, laneId?: string | null) {
    const { state, config } = store.get()
    const c = state.cards[id]
    if (!c) return
    const from = c.statusId
    const laneChange = laneId !== undefined && laneId !== c.laneId
    if (from === to) {
      if (laneChange) await store.dispatch({ type: 'edited', id, patch: { laneId } })
      if (index == null) return
      const list = state.columns[to].filter((x) => x !== id)
      list.splice(Math.min(index, list.length), 0, id)
      await store.dispatch({ type: 'reordered', statusId: to, ids: list })
      return
    }
    const fromM = meaningOf(config, from)
    const toM = meaningOf(config, to)
    const target = config.statuses.find((s) => s.id === to)
    if (!toM || !target) return
    if (index == null && fromM === 'waiting' && toM === 'active') index = 0
    let reason: string | undefined
    let over: string | undefined
    let waitingOn: string | undefined
    let swapped: string | undefined
    const urgent = isExpedite(c, config)
    const grp = groupOfCard(config, c)
    const sc = grp ? scoped({ events: [], state, config }, grp) : { state, config }
    const pool = urgent ? expediteIds(state, config) : wipIds(sc.state, sc.config)
    const poolLimit = urgent ? (config.rules.expedite?.limit ?? 1) : sc.config.rules.wipLimit
    const wipOver = toM === 'active' && fromM !== 'active' && pool.length >= poolLimit
    const colOver = target.limit != null && (state.columns[to]?.length ?? 0) >= target.limit
    if (wipOver || colOver) {
      shakeActive()
      const r = await askOver({
        sub: wipOver ? `${urgent ? t('긴급') : grp ? t('{name} 진행 중', { name: config.groups?.find((g) => g.id === grp)?.name ?? '' }) : t('진행 중')} ${pool.length}/${poolLimit}` : `${target.name} ${state.columns[to]?.length ?? 0}/${target.limit}`,
        cardIds: wipOver ? pool : (state.columns[to] ?? []),
        allowReason: true,
      })
      if (!r) return
      if ('swap' in r) {
        const queue = config.statuses.find((s) => s.meaning === 'queue')
        if (queue) await store.dispatch({ type: 'moved', id: r.swap, to: queue.id, meaning: 'queue', index: 0 })
        swapped = state.cards[r.swap]?.title
      } else {
        reason = r.reason
        over = wipOver ? `${urgent ? t('긴급') : t('진행 중')} ${pool.length + 1}/${poolLimit}` : `${target.name} ${(state.columns[to]?.length ?? 0) + 1}/${target.limit}`
      }
    }
    if (toM === 'waiting') {
      const r = await ask({
        title: t('무엇 때문에 멈췄나요?'),
        body: '',
        suggestions: waitReasons(state, config, c),
        value: c.waitingOn,
        ok: t('{name}에 두기', { name: target.name }),
        optional: true,
      })
      if (r == null) return
      waitingOn = r
    }
    const rect = toM === 'done' ? document.querySelector(`[data-card="${id}"]`)?.getBoundingClientRect() : undefined
    await store.dispatch({ type: 'moved', id, to, meaning: toM, index, reason, over, waitingOn, ...(laneChange ? { laneId } : {}) })
    if (toM === 'done') {
      const at = rect ?? document.querySelector(`[data-card="${id}"]`)?.getBoundingClientRect()
      if (at) window.dispatchEvent(new CustomEvent('flow:sparkle', { detail: { x: at.left + at.width / 2, y: at.top + at.height / 2 } }))
    }
    const parentDone = toM === 'done' ? await completeParent(c.parentId) : null
    if (parentDone) toast(t('{name} 완료로 옮겼어요', { name: eul(`‘${parentDone.title}’`) }), { label: t('되돌리기'), run: () => void store.dispatch({ type: 'moved', id: parentDone.id, to: parentDone.from, meaning: meaningOf(store.get().config, parentDone.from) ?? 'queue' }) })
    else if (toM === 'done') toast(t('끝냈어요'))
    else if (fromM === 'parked' && toM === 'queue') toast(t('약속선을 넘었어요. 이제 하기로 한 일이에요'))
    else if (swapped) toast(t('{name} 할 일로 돌렸어요', { name: eul(`‘${swapped}’`) }))
    else if (reason) toast(t('이유를 남기고 넣었어요'))
  }

  async function completeParent(pid: string | null): Promise<{ id: string; title: string; from: string } | null> {
    const { state, config } = store.get()
    const p = pid ? state.cards[pid] : null
    const done = config.statuses.find((s) => s.meaning === 'done')
    if (!p || !done || meaningOf(config, p.statusId) === 'done') return null
    const kids = Object.values(state.cards).filter((k) => k.parentId === p.id)
    if (!kids.length || kids.some((k) => meaningOf(config, k.statusId) !== 'done')) return null
    await store.dispatch({ type: 'moved', id: p.id, to: done.id, meaning: 'done' })
    return { id: p.id, title: p.title, from: p.statusId }
  }

  async function create(titles: string[], colorId: string | null, marks: string[], startNow: boolean, priorityId: string | null = null, laneId: string | null = null) {
    const { config } = store.get()
    const queue = config.statuses.find((s) => s.meaning === 'queue')
    if (!queue) return
    const ids: string[] = []
    for (const title of titles) {
      const id = uid()
      ids.push(id)
      await store.dispatch({ type: 'created', id, title, colorId, marks, priorityId, laneId, statusId: queue.id, meaning: 'queue' })
    }
    const active = config.statuses.find((s) => s.meaning === 'active')
    if (startNow && active && ids.length === 1) await move(ids[0], active.id)
    else toast(ids.length > 1 ? t('{name}에 {n}장 붙였어요', { name: queue.name, n: ids.length }) : t('{name}에 붙였어요', { name: queue.name }))
  }

  async function writeInto(statusId: string, title: string, colorId: string | null, marks: string[], laneId: string | null = null): Promise<boolean> {
    const { config } = store.get()
    const queue = config.statuses.find((s) => s.meaning === 'queue')
    const target = config.statuses.find((s) => s.id === statusId)
    if (!queue || !target) return false
    const id = uid()
    const direct = target.meaning === 'queue' || target.meaning === 'parked'
    const first = direct ? target : queue
    await store.dispatch({ type: 'created', id, title, colorId, marks, laneId, statusId: first.id, meaning: first.meaning })
    if (!direct) {
      await move(id, target.id)
      if (store.get().state.cards[id]?.statusId !== target.id) toast(t('{name} 칸에 붙여 뒀어요', { name: queue.name }))
    }
    return true
  }

  async function noteHold(id: string, of: number) {
    const { events } = store.get()
    const all = holdsOf(events)
    const cur = all.find((h) => h.id === id && h.at === of)
    if (!cur) return
    const used = [...new Set(all.map((h) => h.reason).filter(Boolean).reverse())]
    const v = await askHoldNote(used, { reason: cur.reason, minutes: cur.minutes })
    if (!v) return
    await store.dispatch({ type: 'interruptNoted', id, of, reason: v.reason, minutes: v.minutes ?? 0 })
  }

  async function hold(id: string) {
    const e = await store.dispatch({ type: 'interrupted', id, timed: true })
    toast(t('홀딩 +1'), { label: t('사유 적기'), run: () => void noteHold(id, e.at) })
  }

  async function resumeHold(id: string) {
    const of = store.get().state.cards[id]?.holdSince
    if (of == null) return
    await store.dispatch({ type: 'interruptEnded', id, of })
    await noteHold(id, of)
  }

  async function tidy(statusId: string, scope: Scope = ALL) {
    const { state, config } = scoped({ ...store.get() }, scope)
    const st = config.statuses.find((s) => s.id === statusId)
    if (!st) return
    const shared = st.meaning === 'active' && st.limit == null
    const urgentLimit = config.rules.expedite?.limit ?? 1
    const urgentOver = shared && wipIds(state, config).length <= config.rules.wipLimit && expediteIds(state, config).length > urgentLimit
    const ids = urgentOver ? expediteIds(state, config) : shared ? wipIds(state, config) : (state.columns[statusId] ?? [])
    const limit = urgentOver ? urgentLimit : shared ? config.rules.wipLimit : (st.limit ?? Infinity)
    const r = await askOver({ sub: `${urgentOver ? t('긴급') : shared ? t('진행 중') : st.name} ${ids.length}/${limit}`, cardIds: ids, allowReason: false })
    if (!r || !('swap' in r)) return
    const queue = config.statuses.find((s) => s.meaning === 'queue')
    if (!queue) return
    await store.dispatch({ type: 'moved', id: r.swap, to: queue.id, meaning: 'queue', index: 0 })
    toast(t('{name} 할 일로 돌렸어요', { name: eul(`‘${state.cards[r.swap]?.title ?? ''}’`) }))
  }

  async function removeHold(id: string, of: number) {
    await store.dispatch({ type: 'interruptRemoved', id, of })
    toast(t('홀딩을 지웠어요'))
  }

  async function removeOverride(id: string, of: number) {
    await store.dispatch({ type: 'overrideRemoved', id, of })
    toast(t('한도 넘김 기록을 지웠어요'))
  }

  return { move, create, writeInto, hold, resumeHold, noteHold, removeHold, removeOverride, tidy }
}
