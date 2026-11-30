import { meaningOf, idsByMeaning } from '../domain/metrics'
import { uid } from '../store/boardStore'
import { useApp } from './context'

export function useActions() {
  const { store, ask, toast, shakeActive } = useApp()

  /** 카드를 옮긴다. laneId를 주면 가로 레인도 바꾼다. 진행 한도와 칸 한도를 넘기면 이유를 묻는다. */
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
    // 대기에서 돌아온 일은 끝내기에 가장 가까우니 끝낼 순서 맨 위로 온다
    if (index == null && fromM === 'waiting' && toM === 'active') index = 0
    let reason: string | undefined
    let waitingOn: string | undefined
    const over: string[] = []
    if (toM === 'active' && fromM !== 'active') {
      const active = idsByMeaning(state, config, 'active').length
      if (active >= config.rules.wipLimit) over.push(`작업 중 전체 ${active}/${config.rules.wipLimit}`)
    }
    if (target.limit != null && (state.columns[to]?.length ?? 0) >= target.limit) over.push(`${target.name} ${state.columns[to]?.length ?? 0}/${target.limit}`)
    if (over.length) {
      shakeActive()
      const r = await ask({
        title: `한도가 꽉 찼어요 (${over.join(', ')})`,
        body: '하던 일을 먼저 끝내는 게 흐름을 지키는 길이에요. 그래도 지금 넣어야 한다면 이유를 적어 주세요. 이유는 회고에 남아요.',
        ok: '이유 적고 옮기기',
      })
      if (r == null) return
      reason = r
    }
    if (toM === 'waiting') {
      const r = await ask({
        title: '무엇을 기다리나요?',
        body: '코드리뷰, DDL 승인처럼 기다리는 것을 적어 두면 며칠째 기다리는지 보여요.',
        suggestions: [...new Set(Object.values(state.cards).map((x) => x.waitingOn.trim()).filter(Boolean))],
        value: c.waitingOn,
        ok: `${target.name}에 두기`,
      })
      if (r == null) return
      waitingOn = r
    }
    const rect = toM === 'done' ? document.querySelector(`[data-card="${id}"]`)?.getBoundingClientRect() : undefined
    await store.dispatch({ type: 'moved', id, to, meaning: toM, index, reason, waitingOn, ...(laneChange ? { laneId } : {}) })
    if (toM === 'done') {
      const at = rect ?? document.querySelector(`[data-card="${id}"]`)?.getBoundingClientRect()
      if (at) window.dispatchEvent(new CustomEvent('flow:sparkle', { detail: { x: at.left + at.width / 2, y: at.top + at.height / 2 } }))
    }
    if (toM === 'done') toast('끝냈어요')
    else if (fromM === 'parked' && toM === 'queue') toast('약속선을 넘었어요. 이제 하기로 한 일이에요')
    else if (reason) toast('한도를 넘겨 옮겼어요. 이유를 기록했어요')
  }

  async function create(titles: string[], colorId: string | null, marks: string[], startNow: boolean, priorityId: string | null = null) {
    const { config } = store.get()
    const queue = config.statuses.find((s) => s.meaning === 'queue')
    if (!queue) return
    const ids: string[] = []
    for (const t of titles) {
      const id = uid()
      ids.push(id)
      await store.dispatch({ type: 'created', id, title: t, colorId, marks, priorityId, statusId: queue.id, meaning: 'queue' })
    }
    const active = config.statuses.find((s) => s.meaning === 'active')
    if (startNow && active && ids.length === 1) await move(ids[0], active.id)
    else toast(ids.length > 1 ? `${queue.name}에 ${ids.length}장 붙였어요` : `${queue.name}에 붙였어요`)
  }

  /** 보드 위에서 적은 스티키를 해당 칸에 붙인다. 작업 중·대기 칸이면 규칙을 거친다. */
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
      if (store.get().state.cards[id]?.statusId !== target.id) toast(`${queue.name} 칸에 붙여 뒀어요`)
    }
    return true
  }

  return { move, create, writeInto }
}
