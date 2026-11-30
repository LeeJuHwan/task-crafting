import { StatefulButton } from '@/components/ui/stateful-button'
import { useEffect, useState } from 'react'
import { MEANINGS, PALETTE, type Config, type Lane, type Mark, type MarkMeaning, type Meaning, type Status, type StickyColor } from '../domain/types'
import { uid, useBoard } from '../store/boardStore'
import { useApp } from './context'
import { PrioBadge } from './Priority'

const REQUIRED: Meaning[] = ['queue', 'active', 'done']

export function RulesView() {
  const { store, toast } = useApp()
  const { config, state } = useBoard(store)
  const [draft, setDraft] = useState<Config>(config)
  useEffect(() => setDraft(config), [config])

  const dirty = JSON.stringify(draft) !== JSON.stringify(config)
  const missing = REQUIRED.filter((m) => !draft.statuses.some((s) => s.meaning === m))
  const blank = draft.statuses.some((s) => !s.name.trim()) || draft.colors.some((c) => !c.name.trim()) || draft.marks.some((m) => !m.name.trim()) || draft.lanes.some((l) => !l.name.trim()) || draft.priorities.some((x) => !x.name.trim())
  const updLane = (i: number, p: Partial<Lane>) => setDraft({ ...draft, lanes: draft.lanes.map((l, j) => (j === i ? { ...l, ...p } : l)) })
  const swapLane = (i: number, d: number) => {
    const a = [...draft.lanes]
    const j = i + d
    if (j < 0 || j >= a.length) return
    ;[a[i], a[j]] = [a[j], a[i]]
    setDraft({ ...draft, lanes: a })
  }
  const updPrio = (i: number, name: string) => setDraft({ ...draft, priorities: draft.priorities.map((x, j) => (j === i ? { ...x, name } : x)) })
  const swapPrio = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= draft.priorities.length) return
    const next = [...draft.priorities]
    ;[next[i], next[j]] = [next[j], next[i]]
    setDraft({ ...draft, priorities: next })
  }
  const prioUse = (id: string) => Object.values(state.cards).filter((c) => c.priorityId === id).length
  const presetPrio = (names: string[]) => setDraft({ ...draft, priorities: names.map((name) => ({ id: 'p-' + uid(), name })) })
  const laneUse = (id: string) => Object.values(state.cards).filter((c) => c.laneId === id).length
  const [openColor, setOpenColor] = useState<string | null>(null)
  const updColor = (i: number, p: Partial<StickyColor>) => setDraft({ ...draft, colors: draft.colors.map((c, j) => (j === i ? { ...c, ...p } : c)) })
  const updMark = (i: number, p: Partial<Mark>) => setDraft({ ...draft, marks: draft.marks.map((m, j) => (j === i ? { ...m, ...p } : m)) })
  const colorUse = (id: string) => Object.values(state.cards).filter((c) => c.colorId === id).length
  const markUse = (id: string) => Object.values(state.cards).filter((c) => c.marks.includes(id)).length

  const upd = (i: number, p: Partial<Status>) => setDraft({ ...draft, statuses: draft.statuses.map((s, j) => (j === i ? { ...s, ...p } : s)) })
  const swap = (i: number, d: number) => {
    const a = [...draft.statuses]
    const j = i + d
    if (j < 0 || j >= a.length) return
    ;[a[i], a[j]] = [a[j], a[i]]
    setDraft({ ...draft, statuses: a })
  }
  const count = (id: string) => state.columns[id]?.length ?? 0

  return (
    <>
    <header className="pg-head">
      <h1>내 규칙</h1>
    </header>
    <div className="page rules">
      <div>
        <p className="lead">이름은 자유롭게 짓고, 계산 방식만 골라 주세요. 지표는 계산 방식으로 계산해요.</p>
      </div>

      <section className="card-sec">
        <h2>상태</h2>
        <div className="st-rows">
          <div className="st-row st-head" aria-hidden="true">
            <span />
            <span>이름</span>
            <span>계산 방식</span>
            <span className="c">칸 한도</span>
            <span className="r">카드</span>
            <span />
          </div>
          {draft.statuses.map((s, i) => (
            <div className="st-row" key={s.id}>
              <div className="ord">
                <button type="button" onClick={() => swap(i, -1)} aria-label="위로">
                  ↑
                </button>
                <button type="button" onClick={() => swap(i, 1)} aria-label="아래로">
                  ↓
                </button>
              </div>
              <input className="inp" value={s.name} onChange={(e) => upd(i, { name: e.target.value })} aria-label="상태 이름" />
              <select className="inp" value={s.meaning} onChange={(e) => upd(i, { meaning: e.target.value as Meaning })} aria-label="의미">
                {MEANINGS.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.name}
                  </option>
                ))}
              </select>
              <input
                className="inp lim"
                inputMode="numeric"
                value={s.limit ?? ''}
                onChange={(e) => {
                  const v = e.target.value.replace(/[^0-9]/g, '')
                  upd(i, { limit: v ? Math.max(1, Number(v)) : undefined })
                }}
                placeholder="없음"
                aria-label={`${s.name} 칸 한도, 비우면 제한 없음`}
                title="이 칸의 한도. 비우면 제한 없음"
              />
              <span className="cnt">{count(s.id)}장</span>
              <button
                type="button"
                className="btn sm"
                disabled={count(s.id) > 0}
                title={count(s.id) > 0 ? '카드를 다른 상태로 옮긴 뒤 지울 수 있어요' : ''}
                onClick={() => setDraft({ ...draft, statuses: draft.statuses.filter((_, j) => j !== i) })}
              >
                지우기
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="btn" onClick={() => setDraft({ ...draft, statuses: [...draft.statuses, { id: 's-' + uid(), name: '새 상태', meaning: 'waiting' }] })}>
          + 상태 추가
        </button>
        <details className="meanings-box">
          <summary>계산 방식과 칸 한도 설명</summary>
          <p className="hint">칸 한도를 적으면 그 칸에 들어갈 카드 수를 제한해요. 할 일에 적으면 다음 작업 TOP N이 되고, 비우면 제한이 없어요.</p>
        <dl className="meanings">
          {MEANINGS.map((m) => (
            <div key={m.key}>
              <dt>{m.name}</dt>
              <dd>{m.desc}</dd>
            </div>
          ))}
        </dl>
        </details>
      </section>

      <section className="card-sec">
        <h2>가로 레인</h2>
        <p className="hint" style={{ margin: '-6px 0 14px' }}>
          보드를 가로로 나눠 일의 흐름을 따로 봐요. 책의 예시처럼 계획에 없던 업무, 프로젝트, 유지보수, 반복 업무로 나누면 서로 경쟁하는 우선순위가 한눈에 보여요. 레인이 없으면 보드는 한 줄이에요.
        </p>
        <div className="st-rows">
          {draft.lanes.map((l, i) => (
            <div className="ln-row" key={l.id}>
              <div className="ord">
                <button type="button" onClick={() => swapLane(i, -1)} aria-label="위로">
                  ↑
                </button>
                <button type="button" onClick={() => swapLane(i, 1)} aria-label="아래로">
                  ↓
                </button>
              </div>
              <input className="inp" value={l.name} onChange={(e) => updLane(i, { name: e.target.value })} aria-label="레인 이름" />
              <span className="cnt">{laneUse(l.id)}장</span>
              <button type="button" className="btn sm" onClick={() => setDraft({ ...draft, lanes: draft.lanes.filter((_, j) => j !== i) })}>
                지우기
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="btn" onClick={() => setDraft({ ...draft, lanes: [...draft.lanes, { id: 'l-' + uid(), name: '' }] })}>
          + 레인 추가
        </button>
      </section>

      <section className="card-sec">
        <h2>스티키 색</h2>
        <p className="hint" style={{ margin: '-6px 0 14px' }}>
          일의 종류를 색으로 나눠요. 회고에서 내 시간이 어떤 종류의 일로 갔는지 색별로 쌓여요. 색이 없으면 모든 스티키가 기본 종이색이에요.
        </p>
        <div className="st-rows">
          {draft.colors.map((c, i) => (
            <div className="kd-row" key={c.id}>
              <div className="kd-pick">
                <button
                  type="button"
                  className="kd-sw"
                  style={{ background: c.color }}
                  aria-label={`${c.name || '이 색'}의 색 바꾸기`}
                  aria-expanded={openColor === c.id}
                  onClick={() => setOpenColor((v) => (v === c.id ? null : c.id))}
                />
                {openColor === c.id && (
                  <div className="palette pop" role="radiogroup" aria-label={`${c.name || '이 색'}의 색`}>
                    {PALETTE.map((p) => (
                      <button
                        key={p.color}
                        type="button"
                        role="radio"
                        aria-checked={c.color === p.color}
                        aria-label={p.name}
                        style={{ background: p.color }}
                        onClick={() => {
                          updColor(i, { color: p.color })
                          setOpenColor(null)
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
              <input className="inp" value={c.name} onChange={(e) => updColor(i, { name: e.target.value })} aria-label="색 이름" />
              <span className="cnt">{colorUse(c.id)}장</span>
              <button type="button" className="btn sm" onClick={() => setDraft({ ...draft, colors: draft.colors.filter((_, j) => j !== i) })}>
                지우기
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => {
            const used = new Set(draft.colors.map((c) => c.color))
            const next = PALETTE.find((p) => !used.has(p.color)) ?? PALETTE[0]
            setDraft({ ...draft, colors: [...draft.colors, { id: 'k-' + uid(), name: '', color: next.color }] })
          }}
        >
          + 색 추가
        </button>
      </section>

      <section className="card-sec">
        <h2>표시</h2>
        <p className="hint" style={{ margin: '-6px 0 14px' }}>
          스티키에 붙이는 꼬리표예요. 이름은 자유이고, 시간 도둑 계산에 쓸지만 골라요. 계획에 없던 업무로 계산하는 표시가 있어야 계획에 없던 업무와 계획 비율이 보이고, 막힘으로 계산하는 표시는 의존성에 들어가요.
        </p>
        <div className="st-rows">
          {draft.marks.map((m, i) => (
            <div className="mk-row" key={m.id}>
              <input className="inp" value={m.name} onChange={(e) => updMark(i, { name: e.target.value })} aria-label="표시 이름" />
              <select className="inp" value={m.meaning} onChange={(e) => updMark(i, { meaning: e.target.value as MarkMeaning })} aria-label="계산 방식">
                <option value="none">계산 안 함 (묶음, 분류용)</option>
                <option value="unplanned">계획에 없던 업무로 계산</option>
                <option value="blocked">막힘으로 계산</option>
              </select>
              <span className="cnt">{markUse(m.id)}장</span>
              <button type="button" className="btn sm" onClick={() => setDraft({ ...draft, marks: draft.marks.filter((_, j) => j !== i) })}>
                지우기
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="btn" onClick={() => setDraft({ ...draft, marks: [...draft.marks, { id: 'm-' + uid(), name: '', meaning: 'none' }] })}>
          + 표시 추가
        </button>
      </section>

      <section className="card-sec">
        <h2>우선순위 등급</h2>
        <p className="hint">
          일이 얼마나 급한지를 나누는 등급이에요. 위에 있을수록 급해요. 스티키에 막대와 이름으로 보이고, 할 일 칸의 번호(꺼낼 순서)와는 따로 움직여요. 칸반에서 말하는 서비스 등급처럼 긴급한 일을 한눈에 구분하는 데 써요.
        </p>
        {draft.priorities.length > 0 && (
          <div className="st-rows">
            {draft.priorities.map((x, i) => (
              <div className="pr-row" key={x.id}>
                <div className="ord">
                  <button type="button" onClick={() => swapPrio(i, -1)} aria-label="위로">
                    ↑
                  </button>
                  <button type="button" onClick={() => swapPrio(i, 1)} aria-label="아래로">
                    ↓
                  </button>
                </div>
                <PrioBadge name={x.name || '이름 없음'} level={i} />
                <input className="inp" value={x.name} onChange={(e) => updPrio(i, e.target.value)} aria-label="등급 이름" />
                <span className="cnt">{prioUse(x.id)}장</span>
                <button type="button" className="btn sm" onClick={() => setDraft({ ...draft, priorities: draft.priorities.filter((_, j) => j !== i) })}>
                  지우기
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="acts">
          {draft.priorities.length === 0 && (
            <>
              <button type="button" className="btn" onClick={() => presetPrio(['P1', 'P2', 'P3'])}>
                P1 · P2 · P3로 시작
              </button>
              <button type="button" className="btn" onClick={() => presetPrio(['긴급', '높음', '보통'])}>
                긴급 · 높음 · 보통으로 시작
              </button>
            </>
          )}
          <button type="button" className="btn ghost" onClick={() => setDraft({ ...draft, priorities: [...draft.priorities, { id: 'p-' + uid(), name: '' }] })}>
            + 등급 추가
          </button>
        </div>
      </section>

      <section className="card-sec">
        <h2>우선순위 규칙</h2>
        <p className="hint" style={{ margin: '-6px 0 12px' }}>
          할 일의 순서를 무엇으로 정하는지 적어 두세요. 보드의 할 일 칸 위에 보여서, 순서를 바꿀 때마다 같은 기준을 쓰게 돼요.
        </p>
        <label className="sr" htmlFor="prio">
          우선순위 규칙
        </label>
        <textarea
          id="prio"
          className="inp"
          rows={3}
          value={draft.rules.priorityRule ?? ''}
          onChange={(e) => setDraft({ ...draft, rules: { ...draft.rules, priorityRule: e.target.value } })}
        />
        <p className="hint" style={{ marginTop: 8 }}>
          예: 남이 나를 기다리는 일이 먼저, 그다음 마감이 정해진 일, 나머지는 들어온 순서.
        </p>
      </section>

      <section className="card-sec">
        <h2>한도와 기준</h2>
        <div className="rule-line">
          <span>진행 한도</span>
          <Stepper value={draft.rules.wipLimit} min={1} max={9} onChange={(v) => setDraft({ ...draft, rules: { ...draft.rules, wipLimit: v } })} />
          <span className="hint">의미가 ‘진행’인 상태를 모두 합친 수예요. 넘기려면 이유를 적어야 해요.</span>
        </div>
        <div className="rule-line">
          <span>리마인드 기준</span>
          <Stepper value={draft.rules.remindAfterDays} min={1} max={30} suffix="일" onChange={(v) => setDraft({ ...draft, rules: { ...draft.rules, remindAfterDays: v } })} />
          <span className="hint">기다림이 이 일수를 넘으면 빨갛게 표시해요.</span>
        </div>
      </section>

      <div className="save-bar">
        {missing.length > 0 && <span className="err">의미가 {missing.map((m) => MEANINGS.find((x) => x.key === m)!.name).join(', ')}인 상태가 하나 이상 있어야 해요.</span>}
        {blank && <span className="err">이름이 빈 상태, 레인, 색, 표시, 우선순위 등급이 있어요.</span>}
        <button className="btn" type="button" disabled={!dirty} onClick={() => setDraft(config)}>
          되돌리기
        </button>
        <StatefulButton
          className="btn pri"
          disabled={!dirty || missing.length > 0 || blank}
          onClick={async () => {
            await store.setConfig({ ...draft, statuses: draft.statuses.map((s) => ({ ...s, name: s.name.trim() })), colors: draft.colors.map((c) => ({ ...c, name: c.name.trim() })), marks: draft.marks.map((m) => ({ ...m, name: m.name.trim() })), lanes: draft.lanes.map((l) => ({ ...l, name: l.name.trim() })), priorities: draft.priorities.map((x) => ({ ...x, name: x.name.trim() })) })
            toast('규칙을 저장했어요')
          }}
        >
          저장
        </StatefulButton>
      </div>
    </div>
    </>
  )
}

function Stepper({ value, min, max, suffix, onChange }: { value: number; min: number; max: number; suffix?: string; onChange: (v: number) => void }) {
  return (
    <span className="stepper">
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} aria-label="줄이기">
        −
      </button>
      <b>
        {value}
        {suffix}
      </b>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} aria-label="늘리기">
        +
      </button>
    </span>
  )
}
