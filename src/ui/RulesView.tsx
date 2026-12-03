import { StatefulButton } from '@/components/ui/stateful-button'
import { useEffect, useState } from 'react'
import { DEFAULT_WORK_HOURS, MEANINGS, PALETTE, type Config, type WorkHours, type Lane, type Mark, type MarkMeaning, type Meaning, type Status, type StickyColor } from '../domain/types'
import { uid, useBoard } from '../store/boardStore'
import { useApp } from './context'
import { PrioBadge } from './Priority'
import { PillSelect } from '@/components/ui/pill-select'
import { Expandable } from '@/components/ui/expandable'
import { IconArchive } from '@tabler/icons-react'
import { fmtDate } from '../domain/time'
import { Dialog } from './Modals'
import { EmojiPicker } from './EmojiPicker'
import { ruleSteps } from '../domain/rules'
import { ro } from '../domain/josa'
import { t } from '../i18n'
import { SortableList, SortableRow } from './SortableRows'
import { moveById } from '../domain/order'

const REQUIRED: Meaning[] = ['queue', 'active', 'done']

export function RulesView() {
  const { store, toast } = useApp()
  const { config, state } = useBoard(store)
  const [draft, setDraft] = useState<Config>(config)
  const wh = draft.rules.workHours ?? DEFAULT_WORK_HOURS
  const steps = draft.rules.priorityRule?.includes('\n') || !draft.rules.priorityRule ? (draft.rules.priorityRule ?? '').split('\n') : ruleSteps(draft.rules.priorityRule)
  const setSteps = (list: string[]) => setDraft({ ...draft, rules: { ...draft.rules, priorityRule: list.join('\n') } })
  const setWh = (p: Partial<WorkHours>) => setDraft({ ...draft, rules: { ...draft.rules, workHours: { ...wh, ...p } } })
  useEffect(() => setDraft(config), [config])

  const dirty = JSON.stringify(draft) !== JSON.stringify(config)
  const missing = REQUIRED.filter((m) => !draft.statuses.some((s) => s.meaning === m))
  const blank = draft.statuses.some((s) => !s.name.trim()) || draft.colors.some((c) => !c.name.trim()) || draft.marks.some((m) => !m.name.trim()) || draft.lanes.some((l) => !l.name.trim()) || (draft.groups ?? []).some((g) => !g.name.trim()) || draft.priorities.some((x) => !x.name.trim())
  const updLane = (i: number, p: Partial<Lane>) => setDraft({ ...draft, lanes: draft.lanes.map((l, j) => (j === i ? { ...l, ...p } : l)) })
  const updPrio = (i: number, name: string) => setDraft({ ...draft, priorities: draft.priorities.map((x, j) => (j === i ? { ...x, name } : x)) })
  const prioUse = (id: string) => Object.values(state.cards).filter((c) => c.priorityId === id).length
  const presetPrio = (names: string[]) => setDraft({ ...draft, priorities: names.map((name) => ({ id: 'p-' + uid(), name })) })
  const laneUse = (id: string) => Object.values(state.cards).filter((c) => c.laneId === id).length
  const openIn = (id: string) => Object.values(state.cards).filter((c) => c.laneId === id && config.statuses.find((s) => s.id === c.statusId)?.meaning !== 'done')
  const [archiving, setArchiving] = useState<Lane | null>(null)
  const setArchived = async (laneId: string, archived: boolean) => {
    const at = Date.now()
    const flip = (ls: Lane[]) => ls.map((l) => (l.id === laneId ? { ...l, archived, archivedAt: archived ? at : undefined } : l))
    await store.setConfig({ ...config, lanes: flip(config.lanes) })
    setDraft((d) => ({ ...d, lanes: flip(d.lanes) }))
  }
  const archive = async (lane: Lane, target: string) => {
    const park = config.statuses.find((s) => s.meaning === 'parked')
    for (const c of openIn(lane.id)) {
      if (target === '__backlog' && park) await store.dispatch({ type: 'moved', id: c.id, to: park.id, meaning: 'parked', laneId: null })
      else if (target !== '__keep') await store.dispatch({ type: 'edited', id: c.id, patch: { laneId: target === '__none' ? null : target } })
    }
    await setArchived(lane.id, true)
    setArchiving(null)
    toast(t('‘{name}’ 레인을 보관했어요', { name: lane.name }))
  }
  const [openColor, setOpenColor] = useState<string | null>(null)
  const updColor = (i: number, p: Partial<StickyColor>) => setDraft({ ...draft, colors: draft.colors.map((c, j) => (j === i ? { ...c, ...p } : c)) })
  const updMark = (i: number, p: Partial<Mark>) => setDraft({ ...draft, marks: draft.marks.map((m, j) => (j === i ? { ...m, ...p } : m)) })
  const colorUse = (id: string) => Object.values(state.cards).filter((c) => c.colorId === id).length
  const markUse = (id: string) => Object.values(state.cards).filter((c) => c.marks.includes(id)).length

  const upd = (i: number, p: Partial<Status>) => setDraft({ ...draft, statuses: draft.statuses.map((s, j) => (j === i ? { ...s, ...p } : s)) })
  const [openStColor, setOpenStColor] = useState<string | null>(null)
  const count = (id: string) => state.columns[id]?.length ?? 0

  return (
    <>
    <header className="pg-head">
      <h1>{t('내 규칙')}</h1>
    </header>
    <div className="page rules">
      <section className="card-sec">
        <h2>{t('상태')}</h2>
        <div className="st-rows">
          <div className="st-row st-head" aria-hidden="true">
            <span />
            <span />
            <span>{t('이름')}</span>
            <span>{t('계산 방식')}</span>
            <span className="c">{t('칸 한도')}</span>
            <span className="r">{t('카드')}</span>
            <span />
          </div>
          <SortableList ids={draft.statuses.map((s) => s.id)} nameOf={(id) => draft.statuses.find((s) => s.id === id)?.name ?? ''} onMove={(a, b) => setDraft((d) => ({ ...d, statuses: moveById(d.statuses, a, b) }))}>
          {draft.statuses.map((s, i) => (
            <SortableRow className="st-row" key={s.id} id={s.id} handleLabel={t('{name} 순서 바꾸기', { name: s.name || t('이름 없음') })}>
              <StatusColor value={s.color} name={s.name} open={openStColor === s.id} onToggle={() => setOpenStColor((v) => (v === s.id ? null : s.id))} onPick={(color) => { upd(i, { color }); setOpenStColor(null) }} />
              <input className="inp" value={s.name} onChange={(e) => upd(i, { name: e.target.value })} aria-label={t('상태 이름')} />
              <select className="inp" value={s.meaning} onChange={(e) => upd(i, { meaning: e.target.value as Meaning })} aria-label={t('의미')}>
                {MEANINGS.map((m) => (
                  <option key={m.key} value={m.key}>
                    {t(m.name)}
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
                aria-label={t('{name} 칸 한도, 비우면 제한 없음', { name: s.name })}
                title={t('이 칸의 한도. 비우면 제한 없음')}
              />
              <span className="cnt">{t('{n}장', { n: count(s.id) })}</span>
              <button
                type="button"
                className="btn sm"
                disabled={count(s.id) > 0}
                title={count(s.id) > 0 ? t('카드를 다른 상태로 옮긴 뒤 지울 수 있어요') : ''}
                onClick={() => setDraft({ ...draft, statuses: draft.statuses.filter((_, j) => j !== i) })}
              >
                {t('지우기@delete')}
              </button>
            </SortableRow>
          ))}
          </SortableList>
        </div>
        <button type="button" className="btn" onClick={() => setDraft({ ...draft, statuses: [...draft.statuses, { id: 's-' + uid(), name: t('새 상태'), meaning: 'waiting' }] })}>
          + {t('상태 추가')}
        </button>
      </section>

      <section className="card-sec">
        <h2>{t('레인 그룹')}</h2>
        <div className="st-rows">
          {(draft.groups ?? []).map((g, i) => (
            <div className="gr-row" key={g.id}>
              <input className="inp" value={g.name} onChange={(e) => setDraft({ ...draft, groups: (draft.groups ?? []).map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} aria-label={t('그룹 이름')} />
              <span className="gr-k">{t('진행 한도')}</span>
              <Stepper value={g.wipLimit} min={1} max={9} onChange={(v) => setDraft({ ...draft, groups: (draft.groups ?? []).map((x, j) => (j === i ? { ...x, wipLimit: v } : x)) })} />
              <span className="cnt">{t('레인 {n}', { n: draft.lanes.filter((l) => !l.archived && (l.groupId ?? draft.groups?.[0]?.id) === g.id).length })}</span>
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  const groups = (draft.groups ?? []).filter((_, j) => j !== i)
                  setDraft({ ...draft, groups, lanes: draft.lanes.map((l) => (l.groupId === g.id ? { ...l, groupId: undefined } : l)) })
                }}
              >
                {t('지우기@delete')}
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => {
            const groups = draft.groups ?? []
            const next = groups.length ? [...groups, { id: 'g-' + uid(), name: '', wipLimit: 1 }] : [{ id: 'g-' + uid(), name: t('업무'), wipLimit: draft.rules.wipLimit }, { id: 'g-' + uid(), name: '', wipLimit: 1 }]
            setDraft({ ...draft, groups: next })
          }}
        >
          + {t('그룹 추가')}
        </button>
      </section>

      <section className="card-sec">
        <h2>{t('가로 레인')}</h2>
        <div className="st-rows">
          <SortableList ids={draft.lanes.filter((l) => !l.archived).map((l) => l.id)} nameOf={(id) => draft.lanes.find((l) => l.id === id)?.name ?? ''} onMove={(a, b) => setDraft((d) => ({ ...d, lanes: moveById(d.lanes, a, b) }))}>
          {draft.lanes.map((l, i) => l.archived ? null : (
            <SortableRow className={`ln-row ${(draft.groups ?? []).length ? 'with-group' : ''}`} key={l.id} id={l.id} handleLabel={t('{name} 순서 바꾸기', { name: l.name || t('이름 없음') })}>
              <input className="inp" value={l.name} onChange={(e) => updLane(i, { name: e.target.value })} aria-label={t('레인 이름')} />
              {(draft.groups ?? []).length > 0 && (
                <select className="inp" value={l.groupId && draft.groups?.some((g) => g.id === l.groupId) ? l.groupId : (draft.groups?.[0]?.id ?? '')} onChange={(e) => updLane(i, { groupId: e.target.value })} aria-label={t('그룹')}>
                  {(draft.groups ?? []).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name || t('이름 없음')}
                    </option>
                  ))}
                </select>
              )}
              <span className="cnt">{t('{n}장', { n: laneUse(l.id) })}</span>
              <button type="button" className="btn sm" disabled={!config.lanes.some((x) => x.id === l.id)} onClick={() => (openIn(l.id).length ? setArchiving(l) : void archive(l, '__keep'))}>
                {t('보관')}
              </button>
              <button type="button" className="btn sm" onClick={() => setDraft({ ...draft, lanes: draft.lanes.filter((_, j) => j !== i) })}>
                {t('지우기@delete')}
              </button>
            </SortableRow>
          ))}
          </SortableList>
        </div>
        {draft.lanes.some((l) => l.archived) && (
          <div className="exp-group ln-box">
            <Expandable title={t('보관함')} summary={t('레인 {n}개', { n: draft.lanes.filter((l) => l.archived).length })}>
              <ArchiveList lanes={draft.lanes.filter((l) => l.archived)} doneOf={(id) => Object.values(state.cards).filter((c) => c.laneId === id && config.statuses.find((x) => x.id === c.statusId)?.meaning === 'done').length} onRestore={(id) => void setArchived(id, false)} />
            </Expandable>
          </div>
        )}
        {archiving && (
          <ArchiveDialog
            lane={archiving}
            open={openIn(archiving.id).length}
            lanes={config.lanes.filter((l) => !l.archived && l.id !== archiving.id)}
            hasBacklog={config.statuses.some((s) => s.meaning === 'parked')}
            onCancel={() => setArchiving(null)}
            onDone={(t) => void archive(archiving, t)}
          />
        )}
        <button type="button" className="btn" onClick={() => setDraft({ ...draft, lanes: [...draft.lanes, { id: 'l-' + uid(), name: '' }] })}>
          + {t('레인 추가')}
        </button>
      </section>

      <section className="card-sec">
        <h2>{t('스티키 색')}</h2>
        <div className="st-rows">
          {draft.colors.map((c, i) => (
            <div className="kd-row" key={c.id}>
              <div className="kd-pick">
                <button
                  type="button"
                  className="kd-sw"
                  style={{ background: c.color }}
                  aria-label={t('{name}의 색 바꾸기', { name: c.name || t('이 색') })}
                  aria-expanded={openColor === c.id}
                  onClick={() => setOpenColor((v) => (v === c.id ? null : c.id))}
                />
                {openColor === c.id && (
                  <div className="palette pop" role="radiogroup" aria-label={t('{name}의 색', { name: c.name || t('이 색') })}>
                    {PALETTE.map((p) => (
                      <button
                        key={p.color}
                        type="button"
                        role="radio"
                        aria-checked={c.color === p.color}
                        aria-label={t(p.name)}
                        title={t(p.name)}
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
              <input className="inp" value={c.name} onChange={(e) => updColor(i, { name: e.target.value })} aria-label={t('색 이름')} />
              <span className="cnt">{t('{n}장', { n: colorUse(c.id) })}</span>
              <button type="button" className="btn sm" onClick={() => setDraft({ ...draft, colors: draft.colors.filter((_, j) => j !== i) })}>
                {t('지우기@delete')}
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
          + {t('색 추가')}
        </button>
      </section>

      <section className="card-sec">
        <h2>{t('표시')}</h2>
        <div className="st-rows">
          {draft.marks.map((m, i) => (
            <div className="mk-row" key={m.id}>
              <EmojiPicker value={m.emoji} label={t('표시 이모지')} onChange={(emoji) => updMark(i, { emoji })} />
              <input className="inp" value={m.name} onChange={(e) => updMark(i, { name: e.target.value })} aria-label={t('표시 이름')} />
              <select className="inp" value={m.meaning} onChange={(e) => updMark(i, { meaning: e.target.value as MarkMeaning })} aria-label={t('계산 방식')}>
                <option value="none">{t('계산 안 함 (묶음, 분류용)')}</option>
                <option value="unplanned">{t('계획에 없던 업무로 계산')}</option>
                <option value="blocked">{t('막힘으로 계산')}</option>
              </select>
              <span className="cnt">{t('{n}장', { n: markUse(m.id) })}</span>
              <button type="button" className="btn sm" onClick={() => setDraft({ ...draft, marks: draft.marks.filter((_, j) => j !== i) })}>
                {t('지우기@delete')}
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="btn" onClick={() => setDraft({ ...draft, marks: [...draft.marks, { id: 'm-' + uid(), name: '', meaning: 'none' }] })}>
          + {t('표시 추가')}
        </button>
      </section>

      <section className="card-sec">
        <h2>{t('우선순위 등급')}</h2>
        {draft.priorities.length > 0 && (
          <div className="st-rows">
            <SortableList ids={draft.priorities.map((x) => x.id)} nameOf={(id) => draft.priorities.find((x) => x.id === id)?.name ?? ''} onMove={(a, b) => setDraft((d) => ({ ...d, priorities: moveById(d.priorities, a, b) }))}>
            {draft.priorities.map((x, i) => (
              <SortableRow className="pr-row" key={x.id} id={x.id} handleLabel={t('{name} 순서 바꾸기', { name: x.name || t('이름 없음') })}>
                <PrioBadge name={x.name || t('이름 없음')} level={i} />
                <input className="inp" value={x.name} onChange={(e) => updPrio(i, e.target.value)} aria-label={t('등급 이름')} />
                <span className="cnt">{t('{n}장', { n: prioUse(x.id) })}</span>
                <button type="button" className="btn sm" onClick={() => setDraft({ ...draft, priorities: draft.priorities.filter((_, j) => j !== i) })}>
                  {t('지우기@delete')}
                </button>
              </SortableRow>
            ))}
            </SortableList>
          </div>
        )}
        <div className="acts">
          {draft.priorities.length === 0 && (
            <>
              <button type="button" className="btn" onClick={() => presetPrio(['P1', 'P2', 'P3'])}>
                {t('P1, P2, P3로 시작')}
              </button>
              <button type="button" className="btn" onClick={() => presetPrio([t('긴급'), t('높음'), t('보통')])}>
                {t('긴급, 높음, 보통으로 시작')}
              </button>
            </>
          )}
          <button type="button" className="btn ghost" onClick={() => setDraft({ ...draft, priorities: [...draft.priorities, { id: 'p-' + uid(), name: '' }] })}>
            + {t('등급 추가')}
          </button>
        </div>
      </section>

      <section className="card-sec">
        <h2>{t('우선순위 규칙')}</h2>
        <ol className="pr-steps">
          {steps.map((x, i) => (
            <li key={i}>
              <span className="pr-n">{i + 1}</span>
              <input className="inp" value={x} placeholder={t('예: 남이 나를 기다리는 일')} aria-label={t('{n}번째 기준', { n: i + 1 })} onChange={(e) => setSteps(steps.map((y, j) => (j === i ? e.target.value : y)))} />
              <span className="ord">
                <button type="button" aria-label={t('위로')} disabled={i === 0} onClick={() => setSteps(steps.map((y, j) => (j === i - 1 ? steps[i] : j === i ? steps[i - 1] : y)))}>
                  ↑
                </button>
                <button type="button" aria-label={t('아래로')} disabled={i === steps.length - 1} onClick={() => setSteps(steps.map((y, j) => (j === i + 1 ? steps[i] : j === i ? steps[i + 1] : y)))}>
                  ↓
                </button>
              </span>
              <button type="button" className="btn sm" onClick={() => setSteps(steps.filter((_, j) => j !== i))}>
                {t('지우기@delete')}
              </button>
            </li>
          ))}
        </ol>
        <button type="button" className="btn" onClick={() => setSteps([...steps, ''])}>
          + {t('기준 추가')}
        </button>
      </section>

      <section className="card-sec">
        <h2>{t('한도와 기준')}</h2>
        {!(draft.groups ?? []).length && <div className="rule-line">
          <span>{t('진행 한도')}</span>
          <Stepper value={draft.rules.wipLimit} min={1} max={9} onChange={(v) => setDraft({ ...draft, rules: { ...draft.rules, wipLimit: v } })} />
        </div>}
        <div className="rule-line">
          <span>{t('리마인드 기준')}</span>
          <Stepper value={draft.rules.remindAfterDays} min={1} max={30} suffix={t('일@unit')} onChange={(v) => setDraft({ ...draft, rules: { ...draft.rules, remindAfterDays: v } })} />
        </div>
        {draft.priorities.length > 0 && (
          <div className="rule-line">
            <span>{t('긴급 한도')}</span>
            <span className="wh">
              <PillSelect
                label={t('긴급으로 볼 우선순위')}
                value={draft.rules.expedite?.priorityId ?? '__off'}
                options={[{ id: '__off', label: t('쓰지 않음') }, ...draft.priorities.map((x, i) => ({ id: x.id, label: <PrioBadge name={x.name} level={i} /> }))]}
                onChange={(id) => setDraft({ ...draft, rules: { ...draft.rules, expedite: { priorityId: id === '__off' ? null : id, limit: draft.rules.expedite?.limit ?? 1 } } })}
              />
              {draft.rules.expedite?.priorityId && (
                <Stepper value={draft.rules.expedite.limit} min={1} max={3} suffix={t('개')} onChange={(v) => setDraft({ ...draft, rules: { ...draft.rules, expedite: { priorityId: draft.rules.expedite?.priorityId ?? null, limit: v } } })} />
              )}
            </span>
          </div>
        )}
        <div className="rule-line">
          <span>{t('업무 시간')}</span>
          <span className="wh">
            <Stepper value={wh.start} min={0} max={wh.end - 1} suffix={t('시')} onChange={(v) => setWh({ start: v })} />
            <span className="wh-sep" aria-hidden="true">~</span>
            <Stepper value={wh.end} min={wh.start + 1} max={24} suffix={t('시')} onChange={(v) => setWh({ end: v })} />
            <PillSelect multi label={t('주말')} value={wh.weekends ? ['we'] : []} options={[{ id: 'we', label: t('주말 포함') }]} onChange={() => setWh({ weekends: !wh.weekends })} />
          </span>
        </div>
      </section>

      <div className={`save-bar ${dirty ? '' : 'idle'}`}>
        {missing.length > 0 && <span className="err">{t('의미가 {names}인 상태가 하나 이상 있어야 해요.', { names: missing.map((m) => t(MEANINGS.find((x) => x.key === m)!.name)).join(', ') })}</span>}
        {blank && <span className="err">{t('이름이 빈 상태, 레인, 색, 표시, 우선순위 등급이 있어요.')}</span>}
        <button className="btn" type="button" disabled={!dirty} onClick={() => setDraft(config)}>
          {t('되돌리기')}
        </button>
        <StatefulButton
          className="btn pri"
          disabled={!dirty || missing.length > 0 || blank}
          onClick={async () => {
            await store.setConfig({ ...draft, statuses: draft.statuses.map((s) => ({ ...s, name: s.name.trim() })), colors: draft.colors.map((c) => ({ ...c, name: c.name.trim() })), marks: draft.marks.map((m) => ({ ...m, name: m.name.trim() })), lanes: draft.lanes.map((l) => ({ ...l, name: l.name.trim() })), priorities: draft.priorities.map((x) => ({ ...x, name: x.name.trim() })) })
            toast(t('규칙을 저장했어요'))
          }}
        >
          {t('저장')}
        </StatefulButton>
      </div>
    </div>
    </>
  )
}

function StatusColor({ value, name, open, onToggle, onPick }: { value?: string; name: string; open: boolean; onToggle: () => void; onPick: (color: string | undefined) => void }) {
  const label = name || t('이 상태')
  return (
    <div className="kd-pick st-pick">
      <button type="button" className={`st-sw ${value ? '' : 'none'}`} style={value ? { background: value } : undefined} aria-label={t('{name}의 색 바꾸기', { name: label })} title={t('칸 색')} aria-expanded={open} onClick={onToggle} />
      {open && (
        <div className="palette pop st-pal" role="radiogroup" aria-label={t('{name}의 색', { name: label })}>
          <button type="button" role="radio" className="none" aria-checked={!value} aria-label={t('색 없음')} title={t('색 없음')} onClick={() => onPick(undefined)} />
          {PALETTE.map((p) => (
            <button key={p.color} type="button" role="radio" aria-checked={value === p.color} aria-label={t(p.name)} title={t(p.name)} style={{ background: p.color }} onClick={() => onPick(p.color)} />
          ))}
        </div>
      )}
    </div>
  )
}

function Stepper({ value, min, max, suffix, onChange }: { value: number; min: number; max: number; suffix?: string; onChange: (v: number) => void }) {
  return (
    <span className="stepper">
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} aria-label={t('줄이기')}>
        −
      </button>
      <b>
        {value}
        {suffix}
      </b>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} aria-label={t('늘리기')}>
        +
      </button>
    </span>
  )
}

function ArchiveDialog({ lane, open, lanes, hasBacklog, onCancel, onDone }: { lane: Lane; open: number; lanes: Lane[]; hasBacklog: boolean; onCancel: () => void; onDone: (target: string) => void }) {
  const opts = [...lanes.map((l) => ({ id: l.id, label: t('{name} 옮기기', { name: ro(l.name) }) })), ...(hasBacklog ? [{ id: '__backlog', label: t('백로그로 보내기') }] : []), { id: '__none', label: t('레인 없음으로') }]
  const [pick, setPick] = useState(opts[0].id)
  return (
    <Dialog onClose={onCancel} labelledBy="arc-t">
      <h3 id="arc-t">{t('‘{name}’ 보관', { name: lane.name })}</h3>
      <p>{t('안 끝난 카드 {n}장을 어디로 옮길까요?', { n: open })}</p>
      <div className="sugg" role="radiogroup" aria-label={t('옮길 곳')}>
        {opts.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={pick === o.id} aria-pressed={pick === o.id} onClick={() => setPick(o.id)}>
            {o.label}
          </button>
        ))}
      </div>
      <div className="acts">
        <button className="btn" type="button" onClick={onCancel}>
          {t('취소')}
        </button>
        <button className="btn pri" type="button" onClick={() => onDone(pick)}>
          {t('옮기고 보관')}
        </button>
      </div>
    </Dialog>
  )
}

function ArchiveList({ lanes, doneOf, onRestore }: { lanes: Lane[]; doneOf: (id: string) => number; onRestore: (id: string) => void }) {
  const [q, setQ] = useState('')
  const [all, setAll] = useState(false)
  const sorted = [...lanes].sort((a, b) => (b.archivedAt ?? 0) - (a.archivedAt ?? 0))
  const hit = sorted.filter((l) => !q.trim() || l.name.toLowerCase().includes(q.trim().toLowerCase()))
  const shown = all || q.trim() ? hit : hit.slice(0, 5)
  return (
    <>
      {lanes.length > 5 && <input className="inp arc-q" placeholder={t('보관한 레인 찾기')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('보관한 레인 찾기')} />}
      <ul className="ln-arc">
        {shown.map((l) => (
          <li key={l.id}>
            <span className="ic" aria-hidden="true">
              <IconArchive size={16} stroke={1.8} />
            </span>
            <span className="tx">
              <b>{l.name}</b>
              <small>
                {l.archivedAt ? t('{date} 보관, ', { date: fmtDate(l.archivedAt) }) : ''}{t('끝낸 일 {n}장', { n: doneOf(l.id) })}
              </small>
            </span>
            <button type="button" className="btn sm" onClick={() => onRestore(l.id)}>
              {t('되살리기')}
            </button>
          </li>
        ))}
        {!shown.length && <li className="arc-none">{t('찾는 레인이 없어요')}</li>}
      </ul>
      {!q.trim() && hit.length > 5 && (
        <button type="button" className="link-btn arc-more" onClick={() => setAll((v) => !v)}>
          {all ? t('접기') : t('{n}개 더 보기', { n: hit.length - 5 })}
        </button>
      )}
    </>
  )
}
