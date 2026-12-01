import { useRef, useState, type ReactNode } from 'react'
import { canCount, colorOf } from '../domain/marks'
import { DAY, dayStart, daysSince, fmtDate, weekStart } from '../domain/time'
import { KEPT_LABEL, PAPER, type Card, type Config, type WorkEvent } from '../domain/types'
import type { BoardState } from '../domain/reduce'
import { weekReport, type WeekReport } from '../domain/weekly'
import { effOf, fmtHours, timeReport, type TimeReport } from '../domain/tracking'
import { useBoard } from '../store/boardStore'
import { ALL, groupOfLane, scoped, validScope } from '../domain/scope'
import { useApp } from './context'
import { DoneCheck } from './Badges'
import { useActions } from './actions'
import { IconCheck, IconTriangle, IconX } from '@tabler/icons-react'
import { Donut, TrendArea } from '@/components/ui/charts'
import { CountUp } from '@/components/ui/count-up'
import { TextGenerate } from '@/components/ui/text-generate'

const days = (n: number) => (n < 1 ? '하루 안' : `${Math.floor(n)}일`)
const pctOf = (r: WeekReport) => (r.done.length ? Math.round((r.planned / r.done.length) * 100) : null)
const short = (t: number) => {
  const d = new Date(t)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

function Delta({ now, prev, better, unit = '', than = '지난주' }: { now: number | null; prev: number | null; better: 'up' | 'down'; unit?: string; than?: string }) {
  if (now == null || prev == null) return <span className="dtag">{than} 기록 없음</span>
  const d = Math.round((now - prev) * 10) / 10
  if (d === 0) return <span className="dtag">{than}와 같음</span>
  const good = d > 0 === (better === 'up')
  return (
    <span className={`dtag ${good ? 'good' : 'bad'}`} title={`${than} ${prev}${unit}`}>
      <span aria-hidden="true">{d > 0 ? '▲' : '▼'}</span> {Math.abs(d)}
      {unit}
      <small>{than} 대비</small>
    </span>
  )
}

function Metric({ name, ask, value, unit, children, tone, delta }: { name: string; ask: string; value: ReactNode; unit?: string; children?: ReactNode; tone?: 'bad' | ''; delta?: ReactNode }) {
  return (
    <article className={`metric2 ${tone ?? ''}`}>
      <header>
        <div>
          <h3>{name}</h3>
          <p>{ask}</p>
        </div>
        {delta}
      </header>
      <div className="val">
        {value}
        {unit && <small>{unit}</small>}
      </div>
      {children}
    </article>
  )
}

function KV({ k, v, tone }: { k: string; v: ReactNode; tone?: 'good' | 'bad' | 'warn' | '' }) {
  return (
    <div className="kv">
      <span>{k}</span>
      <b className={tone ?? ''}>{v}</b>
    </div>
  )
}

export function Review({ mode }: { mode: 'retro' | 'metrics' }) {
  const { store, host } = useApp()
  const snap = useBoard(store)
  const [offset, setOffset] = useState<number | null>(null)
  const [scale, setScaleState] = useState<'day' | 'week'>(() => (host.prefs.get('flow:scale') === 'day' ? 'day' : 'week'))
  const setScale = (v: 'day' | 'week') => {
    host.prefs.set('flow:scale', v)
    setScaleState(v)
  }
  const [dayOff, setDayOff] = useState(0)
  const now = Date.now()

  const [scopePref, setScopePref] = useState(() => host.prefs.get('flow:review-scope'))
  const scope = validScope(snap.config, scopePref)
  const pickScope = (v: string) => {
    host.prefs.set('flow:review-scope', v)
    setScopePref(v)
  }
  const src = scoped({ events: snap.events, state: snap.state, config: snap.config }, scope)
  const liveLanes = snap.config.lanes.filter((l) => !l.archived)
  const groups = snap.config.groups ?? []
  const laneId = scope.startsWith('lane:') ? scope.slice(5) : null
  const groupId = laneId ? groupOfLane(snap.config, laneId) ?? ALL : scope
  const shownLanes = groupId === ALL ? liveLanes : liveLanes.filter((l) => groupOfLane(snap.config, l.id) === groupId)
  const scopeSel =
    liveLanes.length > 0 ? (
      <div className="scope-bar">
        {groups.length > 0 && (
          <span className="scope-tabs" role="tablist" aria-label="그룹">
            {[{ id: ALL, name: '전체' }, ...groups].map((g) => (
              <button key={g.id} type="button" role="tab" aria-selected={groupId === g.id} onClick={() => pickScope(g.id)}>
                {g.name}
              </button>
            ))}
          </span>
        )}
        {shownLanes.length > 1 && (
          <span className="scope-lanes" role="group" aria-label="레인">
            {shownLanes.map((l) => (
              <button key={l.id} type="button" aria-pressed={laneId === l.id} onClick={() => pickScope(laneId === l.id ? groupId : 'lane:' + l.id)}>
                {l.name}
              </button>
            ))}
          </span>
        )}
      </div>
    ) : null

  const thisWeek = weekStart(now)
  const autoOffset = weekReport(src.events, src.state, src.config, thisWeek, now).done.length === 0 && weekReport(src.events, src.state, src.config, thisWeek - 7 * DAY, now).done.length > 0 ? 1 : 0
  const off = offset ?? autoOffset
  const start = thisWeek - off * 7 * DAY
  const weeks = [3, 2, 1, 0].map((i) => weekReport(src.events, src.state, src.config, start - i * 7 * DAY, now))
  const r = weeks[3]
  const prev = weeks[2]
  const pileEnd = Math.max(0, off - 2)
  const piles = [3, 2, 1, 0].map((i) => ({ off: pileEnd + i, report: weekReport(src.events, src.state, src.config, thisWeek - (pileEnd + i) * 7 * DAY, now) }))
  const limit = src.config.rules.wipLimit
  const hasHistory = snap.events.length > 0
  const title = mode === 'retro' ? '회고' : '지표'

  const today = dayStart(now)
  const day = today - dayOff * DAY
  const dayNames = '일월화수목금토'
  const scaleTabs = (
    <div className="track-tabs" role="group" aria-label="기간">
      <button type="button" aria-pressed={scale === 'day'} onClick={() => setScale('day')}>
        일간
      </button>
      <button type="button" aria-pressed={scale === 'week'} onClick={() => setScale('week')}>
        주간
      </button>
    </div>
  )
  const tools = (
    <>
      {scaleTabs}
      {scopeSel}
    </>
  )
  const head = scale === 'day' ? (
    <header className="pg-head">
      <h1>{title}</h1>
      {tools}
      <div className="weeknav" role="group" aria-label="날짜 고르기">
        <button type="button" onClick={() => setDayOff(dayOff + 1)} aria-label="전날">
          ‹
        </button>
        <span className="range">
          {short(day)} ({dayNames[new Date(day).getDay()]})
          {dayOff === 0 && <em>오늘</em>}
          {dayOff === 1 && <em>어제</em>}
        </span>
        <button type="button" onClick={() => setDayOff(Math.max(0, dayOff - 1))} disabled={dayOff === 0} aria-label="다음 날">
          ›
        </button>
      </div>
      {dayOff > 1 && (
        <button type="button" className="link-btn" onClick={() => setDayOff(0)}>
          오늘로
        </button>
      )}
    </header>
  ) : (
    <header className="pg-head">
      <h1>{title}</h1>
      {tools}
      <div className="weeknav" role="group" aria-label="주 고르기">
        <button type="button" onClick={() => setOffset(off + 1)} aria-label="지난주">
          ‹
        </button>
        <span className="range">
          {short(r.start)} – {short(r.end - DAY)}
          {off === 0 && <em>이번 주</em>}
          {off === 1 && <em>지난주</em>}
        </span>
        <button type="button" onClick={() => setOffset(Math.max(0, off - 1))} disabled={off === 0} aria-label="다음 주">
          ›
        </button>
      </div>
      {off > 1 && (
        <button type="button" className="link-btn" onClick={() => setOffset(0)}>
          이번 주로
        </button>
      )}
    </header>
  )

  if (!hasHistory) {
    return (
      <>
        {head}
        <div className="rv-empty2">
          <h2>아직 돌아볼 기록이 없어요</h2>
          <div className="acts">
            <a className="btn pri" href="#board">
              보드로 가기
            </a>
          </div>
        </div>
      </>
    )
  }

  if (scale === 'day') {
    return (
      <>
        {head}
        <div className="page">{mode === 'retro' ? <DayRetro day={day} now={now} src={src} /> : <DayMetrics day={day} now={now} src={src} />}</div>
      </>
    )
  }

  const times = weeks.map((w) => timeReport(src.events, src.state, src.config, w.start, w.end, now))
  const weekTime = times[3]
  const prevTime = times[2]
  const eff = effOf(weekTime)
  const countsUnplanned = canCount(src.config, 'unplanned')
  const reflections = src.events.filter((e): e is Extract<typeof e, { type: 'reflected' }> => e.type === 'reflected')
  const noteFor = (week: number) => [...reflections].reverse().find((e) => e.week === week)?.text ?? ''
  const prevNote = noteFor(r.start - 7 * DAY)
  const keptEv = [...src.events].reverse().find((e) => e.type === 'reflectionChecked' && e.week === r.start - 7 * DAY)
  const prevKept = keptEv?.type === 'reflectionChecked' ? keptEv.result : undefined
  const neglected = Object.values(src.state.cards)
    .filter((c) => {
      const m = src.config.statuses.find((x) => x.id === c.statusId)?.meaning
      return (m === 'queue' || m === 'active' || m === 'waiting') && daysSince(c.enteredAt, now) >= 7
    })
    .sort((a, b) => a.enteredAt - b.enteredAt)
  const distribution = (cards: Card[]) => {
    const groups = new Map<string, { name: string; color: string; n: number }>()
    cards.forEach((c) => {
      const k = src.config.colors.find((x) => x.id === c.colorId)
      const key = k?.id ?? 'none'
      const g = groups.get(key) ?? {
        name: k?.name ?? '색 없음',
        color: k?.color ?? PAPER,
        n: 0,
      }
      g.n++
      groups.set(key, g)
    })
    return [...groups.values()].sort((a, b) => b.n - a.n)
  }
  const pct = countsUnplanned ? pctOf(r) : null
  const wl = weeks.map((w) => short(w.start))
  const over = Math.max(0, r.maxActive - limit)
  const waitGroups = [
    ...r.waits
      .reduce((m, w) => {
        const k = w.who.trim() || '적지 않음'
        const g = m.get(k) ?? { who: k, n: 0, total: 0, max: 0 }
        g.n++
        g.total += w.days
        g.max = Math.max(g.max, w.days)
        m.set(k, g)
        return m
      }, new Map<string, { who: string; n: number; total: number; max: number }>())
      .values(),
  ].sort((a, b) => b.total - a.total)

  const says: { thief: string; text: string; ok?: boolean }[] = []
  if (countsUnplanned && r.unplanned > r.planned && r.unplanned)
    says.push({
      thief: '계획에 없던 업무',
      text: `계획에 없던 업무가 계획한 업무보다 많았어요(${r.unplanned}장 대 ${r.planned}장). ${prev.unplanned > prev.planned ? '2주 연속이에요. 팀과 우선순위를 다시 맞춰 보세요.' : '다음 주에도 그러면 팀과 공유하세요.'}`,
    })
  if (r.maxActive > limit)
    says.push({
      thief: '너무 많은 진행 중 업무',
      text: `작업 중인 일이 한때 ${r.maxActive}개까지 열렸어요. 한도는 ${limit}개예요.`,
    })
  if (r.overrides.length)
    says.push({
      thief: '너무 많은 진행 중 업무',
      text: `한도를 ${r.overrides.length}번 넘겼어요. 같은 이유가 반복되면 한도나 일하는 방식을 바꿀 때예요.`,
    })
  if (waitGroups[0] && waitGroups[0].max >= src.config.rules.remindAfterDays)
    says.push({
      thief: '의존성',
      text: `‘${waitGroups[0].who}’를 기다리는 데 가장 오래 걸렸어요(${waitGroups[0].n}장, 최장 ${days(waitGroups[0].max)}).`,
    })
  if (neglected.length)
    says.push({
      thief: '방치된 업무',
      text: `7일 넘게 같은 칸에 있는 일이 ${neglected.length}장이에요. 끝내거나 버릴 때예요.`,
    })
  if (!says.length)
    says.push({
      thief: '',
      text: r.done.length ? '이번 주는 무난했어요. 다음 주 할 일 순서만 확인하세요.' : '이 주에 끝낸 일이 아직 없어요. 진행 중인 일부터 끝내 보세요.',
      ok: true,
    })

  return (
    <>
      {head}
      <div className="page">
        {mode === 'retro' ? (
          <>
            <section className="summary">
              <div className="sum-nums">
                <div>
                  <b>
                    <CountUp value={r.done.length} />
                  </b>
                  <span>끝낸 일</span>
                </div>
                {countsUnplanned && (
                  <div>
                    <b>{pct == null ? '–' : <CountUp value={pct} suffix="%" />}</b>
                    <span>계획한 업무</span>
                  </div>
                )}
                <div>
                  <b>
                    <CountUp value={r.interruptions.length} />
                  </b>
                  <span>계획에 없던 업무</span>
                </div>
                <div>
                  <b className={r.overrides.length ? 'bad' : ''}>
                    <CountUp value={r.overrides.length} />
                  </b>
                  <span>한도 넘김</span>
                </div>
              </div>
              <ul className="says2">
                {says.slice(0, 4).map((x, i) => (
                  <li key={i} className={x.ok ? 'ok' : ''}>
                    {x.thief && says.findIndex((y) => y.thief === x.thief) === i && <span className="thief-tag">{x.thief}</span>}
                    <TextGenerate key={r.start + x.text} text={x.text} delay={i * 0.12} />
                  </li>
                ))}
              </ul>
            </section>

            <div className="retro-grid">
              <div className="rg-main">
                <TimeSection report={weekTime} config={src.config} state={src.state} title="카드별 시간" />
              </div>
              <aside className="rg-side">
                {prevNote && (
                  <section className="pinned" aria-label="지난주에 정한 것">
                    <div className={`pin-note ${prevKept ? `kept-${prevKept}` : ''}`}>
                      <span className="k">지난주에 정한 것</span>
                      <p>{prevNote}</p>
                      <div className="kept" role="group" aria-label="지켰나요">
                        {(['kept', 'partly', 'missed'] as const).map((k) => (
                          <button key={k} type="button" className={`kept-${k}`} aria-pressed={prevKept === k} aria-label={KEPT_LABEL[k]} title={KEPT_LABEL[k]} onClick={() => void store.dispatch({ type: 'reflectionChecked', week: r.start - 7 * DAY, result: k })}>
                            {k === 'kept' ? <IconCheck size={16} stroke={3} /> : k === 'partly' ? <IconTriangle size={14} stroke={2.6} /> : <IconX size={16} stroke={3} />}
                          </button>
                        ))}
                      </div>
                    </div>
                  </section>
                )}

                <HoldCard report={weekTime} />
                <StopCard report={weekTime} />

                <section className="block">
                  <header className="block-h">
                    <h2>방치된 업무 {neglected.length}</h2>
                  </header>
                  {neglected.length ? (
                    <div className="mini-stickies">
                      {neglected.slice(0, 10).map((c) => (
                        <div key={c.id} className="ms" style={{ background: colorOf(c, src.config) }}>
                          <span className="t">{c.title}</span>
                          <span className="d">
                            {src.config.statuses.find((x) => x.id === c.statusId)?.name}에 <b>{daysSince(c.enteredAt, now)}일</b>
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="none">오래 묵은 일이 없어요.</p>
                  )}
                </section>

                <Adjust key={r.start} week={r.start} initial={noteFor(r.start)} disabled={false} />
              </aside>
            </div>
          </>
        ) : (
          <>
            <section className="hero2">
              <article className="hcard">
                <header>
                  <div>
                    <h2>업무 효율성</h2>
                  </div>
                  <Delta now={eff} prev={effOf(prevTime)} better="up" unit="%p" />
                </header>
                <div className="hbody">
                  <Donut
                    label="업무 효율성"
                    center={eff == null ? '–' : <CountUp value={eff} suffix="%" />}
                    sub="효율성"
                    parts={[
                      {
                        name: '작업',
                        value: weekTime.active,
                        color: 'var(--f-series)',
                      },
                      {
                        name: '대기',
                        value: weekTime.wait,
                        color: 'var(--f-bad)',
                      },
                    ]}
                  />
                  <div className="kvs">
                    <KV k="작업한 시간" v={fmtHours(weekTime.active)} />
                    <KV k="기다린 시간" v={fmtHours(weekTime.wait)} tone={weekTime.wait > weekTime.active ? 'bad' : ''} />
                    <KV
                      k="가장 오래 기다린 것"
                      v={waitGroups[0] ? `${waitGroups[0].who} ${days(waitGroups[0].max)}` : '없음'}
                      tone={waitGroups[0] && waitGroups[0].max >= src.config.rules.remindAfterDays ? 'warn' : ''}
                    />
                    <p className="hnote">
                      {eff == null
                        ? '작업이나 대기한 시간이 생기면 계산돼요.'
                        : eff < 40
                          ? '일한 시간보다 기다린 시간이 길어요. 아래 의존성과 대기 표에서 무엇을 기다렸는지 보세요.'
                          : '기다림보다 일한 시간이 길었어요.'}
                    </p>
                  </div>
                </div>
              </article>
              <article className="hcard">
                <header>
                  <div>
                    <h2>일 종류</h2>
                  </div>
                </header>
                {r.done.length ? (
                  <div className="hbody">
                    <Donut
                      label="일 종류"
                      center={<CountUp value={r.done.length} suffix="장" />}
                      sub="끝낸 일"
                      parts={distribution(r.done).map((g) => ({
                        name: g.name,
                        value: g.n,
                        color: g.color,
                      }))}
                    />
                    <div className="kvs">
                      <ul className="legend">
                        {distribution(r.done).map((g) => (
                          <li key={g.name}>
                            <i style={{ background: g.color }} />
                            <span>{g.name}</span>
                            <b>{Math.round((g.n / r.done.length) * 100)}%</b>
                            <em>{g.n}장</em>
                          </li>
                        ))}
                      </ul>
                      {countsUnplanned && (
                        <>
                          <KV k="계획한 업무" v={pct == null ? '–' : `${pct}%`} />
                          <KV k="계획에 없던 업무" v={`${r.unplanned}장`} tone={r.unplanned > r.planned ? 'bad' : ''} />
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="none">이 주에 끝낸 일이 없어요.</p>
                )}
              </article>
            </section>

            <section className="block">
              <header className="block-h">
                <h2>주간 지표</h2>
              </header>
              <div className="metrics2">
                <Metric name="끝낸 일" ask="얼마나 끝냈나" value={<CountUp value={r.done.length} />} unit="장" delta={<Delta now={r.done.length} prev={prev.done.length} better="up" unit="장" />}>
                  <TrendArea name="끝낸 일" labels={wl} values={weeks.map((w) => w.done.length)} fmt={(v) => `${v}장`} />
                </Metric>
                <Metric
                  name="걸린 시간"
                  ask="시작부터 끝까지 며칠 걸렸나"
                  value={r.flowTimeMedian == null ? '–' : r.flowTimeMedian < 1 ? '당일' : r.flowTimeMedian.toFixed(1)}
                  unit={r.flowTimeMedian != null && r.flowTimeMedian >= 1 ? '일' : undefined}
                  delta={
                    <Delta now={r.flowTimeMedian == null ? null : Math.round(r.flowTimeMedian * 10) / 10} prev={prev.flowTimeMedian == null ? null : Math.round(prev.flowTimeMedian * 10) / 10} better="down" unit="일" />
                  }
                >
                  <TrendArea name="걸린 시간" labels={wl} values={weeks.map((w) => (w.flowTimeMedian == null ? null : Math.round(w.flowTimeMedian * 10) / 10))} fmt={(v) => (v < 1 ? '당일' : `${v}일`)} />
                </Metric>
                <Metric
                  name="홀딩"
                  ask="다른 업무로 끊긴 횟수"
                  value={<CountUp value={weekTime.holds} />}
                  unit="번"
                  delta={<Delta now={weekTime.holds} prev={prevTime.holds} better="down" unit="번" />}
                >
                  <TrendArea name="홀딩" labels={wl} values={times.map((t) => t.holds)} fmt={(v) => `${v}번`} />
                </Metric>
                <Metric
                  name="동시 진행"
                  ask="시작하고 안 끝난 일이 가장 많을 때"
                  value={<CountUp value={r.maxLoad} />}
                  unit="장"
                  tone={r.maxActive > limit ? 'bad' : ''}
                  delta={<Delta now={r.maxLoad} prev={prev.maxLoad} better="down" unit="장" />}
                >
                  <TrendArea name="동시 진행" labels={wl} values={weeks.map((w) => w.maxLoad)} fmt={(v) => `${v}장`} />
                </Metric>
              </div>
            </section>

            <section className="block">
              <header className="block-h">
                <h2>4주 동안 끝낸 스티키</h2>
              </header>
              <div className="piles2">
                {piles.map(({ off: o, report: w }) => (
                  <button key={w.start} type="button" className="pile2" aria-pressed={o === off} onClick={() => setOffset(o)} aria-label={`${short(w.start)} 주, 끝낸 일 ${w.done.length}장`}>
                    <div className="stack" aria-hidden="true">
                      {w.done.map((c) => (
                        <span key={c.id} style={{ background: colorOf(c, src.config) }} title={c.title} />
                      ))}
                    </div>
                    <span className="lbl">
                      {short(w.start)} 주 <b>{w.done.length}</b>
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section className="block">
              <header className="block-h">
                <h2>시간 도둑</h2>
              </header>
              <div className="thief-grid">
                <article className="tcard">
                  <h3>너무 많은 진행 중 업무</h3>
                  <div className="wip-vis">
                    <div className="wip-box">
                      <span className="lim">한도 {limit}</span>
                      {Array.from({ length: limit }).map((_, i) => (
                        <span key={i} className={`wip-sq ${i < Math.min(r.maxActive, limit) ? '' : 'empty'}`} />
                      ))}
                    </div>
                    {over > 0 && (
                      <div className="wip-out">
                        {Array.from({ length: over }).map((_, i) => (
                          <span key={i} className="wip-sq" />
                        ))}
                      </div>
                    )}
                  </div>
                  <OverrideList items={r.overrides} state={src.state} withDate />
                </article>
                <article className="tcard">
                  <h3>의존성과 대기</h3>
                  {waitGroups.length ? (
                    <table className="wtable">
                      <thead>
                        <tr>
                          <th>기다린 것</th>
                          <th>장</th>
                          <th>평균</th>
                          <th>최장</th>
                        </tr>
                      </thead>
                      <tbody>
                        {waitGroups.map((g) => (
                          <tr key={g.who}>
                            <td>{g.who}</td>
                            <td>{g.n}</td>
                            <td>{days(g.total / g.n)}</td>
                            <td className={g.max >= src.config.rules.remindAfterDays ? 'bad' : ''}>{days(g.max)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="none">기다린 일이 없어요.</p>
                  )}
                </article>
                <article className="tcard">
                  <h3>계획에 없던 업무 {countsUnplanned ? r.interruptions.length : ''}</h3>
                  {!countsUnplanned ? (
                    <p className="none">
                      <a href="#rules">내 규칙</a>에서 계획에 없던 업무로 계산할 표시를 만들면 보여요.
                    </p>
                  ) : r.interruptions.length ? (
                    <ul className="rows">
                      {r.interruptions.map((c) => (
                        <li key={c.id}>
                          <span className="t">{c.title}</span>
                          <span className="d">{fmtDate(c.createdAt)}에 들어옴</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="none">계획에 없던 업무가 없었어요.</p>
                  )}
                </article>
                <HoldCard report={weekTime} />
                <StopCard report={weekTime} />
                <LaneCard report={weekTime} state={src.state} config={src.config} />
              </div>
            </section>
          </>
        )}
      </div>
    </>
  )
}

function Adjust({ week, initial, disabled, daily = false }: { week: number; initial: string; disabled: boolean; daily?: boolean }) {
  const { store, toast } = useApp()
  const [text, setText] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const ref = useRef<HTMLTextAreaElement>(null)
  const dirty = text.trim() !== saved.trim()
  const save = async () => {
    if (disabled || !dirty) return
    await store.dispatch(daily ? { type: 'dayNoted', day: week, text: text.trim() } : { type: 'reflected', week, text: text.trim() })
    setSaved(text.trim())
    toast(daily ? '내일 회고 맨 위에 붙여 둘게요' : '다음 주 회고 맨 위에 붙여 둘게요')
  }
  return (
    <section className="block" aria-labelledby="adj-t">
      <header className="block-h">
        <h2 id="adj-t">{daily ? '내일 먼저 할 것' : '다음 주에 바꿀 것'}</h2>
      </header>
      <div className="adjust-note">
        <label className="k" htmlFor="adj-in">
          {daily ? '내일 먼저 할 것' : '다음 주에 해 볼 것'}
        </label>
        <textarea
          id="adj-in"
          ref={ref}
          rows={2}
          value={text}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault()
              void save()
            }
          }}
        />
        <div className="adj-foot">
          {disabled ? (
            <span>예시 기록에서는 저장하지 않아요</span>
          ) : dirty ? (
            <>
              <span>⌘ Enter</span>
              <button type="button" onClick={() => void save()}>
                붙여 두기
              </button>
            </>
          ) : saved ? (
            <span>붙여 뒀어요</span>
          ) : (
            <span>한 줄이면 충분해요</span>
          )}
        </div>
      </div>
    </section>
  )
}

function TimeSection({ report, config, state, title, totals = true }: { report: TimeReport; config: Config; state: BoardState; title: string; totals?: boolean }) {
  const { openCard, selectedCard: selected } = useApp()
  const max = Math.max(1, ...report.cards.map((c) => c.active + c.wait))
  const done = report.cards.filter((c) => c.done).length
  return (
    <section className="block">
      <header className="block-h">
        <h2>{title}</h2>
      </header>
      {totals && (
      <div className="sum-nums tt-sum">
        <div>
          <b>{fmtHours(report.active)}</b>
          <span>작업</span>
        </div>
        <div>
          <b>{fmtHours(report.wait)}</b>
          <span>대기</span>
        </div>
        <div>
          <b className={report.holds ? 'bad' : ''}>{report.holds}번</b>
          <span>홀딩{report.holdMs > 0 ? ` ${fmtHours(report.holdMs)}` : ''}</span>
        </div>
        <div>
          <b>{done}</b>
          <span>끝낸 일</span>
        </div>
      </div>
      )}
      {report.cards.length === 0 ? (
        <p className="none">기록이 없어요.</p>
      ) : (
        <>
          <div className="tt-legend" aria-hidden="true">
            <span>
              <i className="k-active" />
              작업
            </span>
            <span>
              <i className="k-wait" />
              대기
            </span>
          </div>
          <div className="tt">
            {report.cards.map((c) => {
              const card = state.cards[c.id]
              const status = config.statuses.find((s) => s.id === card.statusId)?.name ?? ''
              const parts = [
                c.active > 0 && `작업 ${fmtHours(c.active)}`,
                c.wait > 0 && `대기 ${fmtHours(c.wait)}`,
                c.holds > 0 && `홀딩 ${c.holds}번`,
              ].filter(Boolean)
              return (
                <div key={c.id} className={`tt-row ${selected === c.id ? 'is-sel' : ''}`} role="button" tabIndex={0} onClick={() => openCard(selected === c.id ? null : c.id)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), openCard(c.id))}>
                  <span className="sw" style={{ background: colorOf(card, config) }} aria-hidden="true" />
                  <span className="t" title={card.title}>
                    {card.title}
                    {c.done ? <DoneCheck className="fin" /> : <small>{status}</small>}
                    {c.holds > 0 && (
                      <span className="tt-dots" aria-label={`홀딩 ${c.holds}번`}>
                        {Array.from({ length: Math.min(c.holds, 6) }).map((_, i) => (
                          <i key={i} />
                        ))}
                      </span>
                    )}
                    {c.reasons.length > 0 && <small>{c.reasons.join(', ')}</small>}
                  </span>
                  <span className="tt-bar" aria-hidden="true">
                    <i className="k-active" style={{ width: `${(c.active / max) * 100}%` }} />
                    <i className="k-wait" style={{ width: `${(c.wait / max) * 100}%` }} />
                  </span>
                  <span className="h">{parts.length ? parts.join(', ') : '–'}</span>
                </div>
              )
            })}
          </div>
        </>
      )}
    </section>
  )
}

type Src = { events: WorkEvent[]; state: BoardState; config: Config }

function DayRetro({ day, now, src }: { day: number; now: number; src: Src }) {
  const { store } = useApp()
  const report = timeReport(src.events, src.state, src.config, day, day + DAY, now)
  const rep = weekReport(src.events, src.state, src.config, day, now, DAY)
  const overrides = rep.overrides
  const arrived = src.events.filter((e) => e.type === 'created' && e.at >= day && e.at < day + DAY && src.state.cards[e.id]).length
  const noteOf = (d: number) => [...src.events].reverse().find((e) => e.type === 'dayNoted' && e.day === d)
  const prevNote = noteOf(day - DAY)
  const prevText = prevNote?.type === 'dayNoted' ? prevNote.text : ''
  const todayNote = noteOf(day)
  const keptEv = [...src.events].reverse().find((e) => e.type === 'dayChecked' && e.day === day - DAY)
  const prevKept = keptEv?.type === 'dayChecked' ? keptEv.result : undefined
  const done = report.cards.filter((c) => c.done).length
  return (
    <>
      <section className="summary">
        <div className="sum-nums">
          <div>
            <b>
              <CountUp value={done} />
            </b>
            <span>끝낸 일</span>
          </div>
          <div>
            <b className={arrived > done && arrived > 0 ? 'bad' : ''}>
              <CountUp value={arrived} />
            </b>
            <span>들어온 일</span>
          </div>
          <div>
            <b className={report.holds ? 'bad' : ''}>
              <CountUp value={report.holds} />
            </b>
            <span>홀딩</span>
          </div>
          <div>
            <b className={overrides.length ? 'bad' : ''}>
              <CountUp value={overrides.length} />
            </b>
            <span>한도 넘김</span>
          </div>
        </div>
        <ul className="says2">
          <li className={rep.maxActive > src.config.rules.wipLimit ? '' : 'ok'}>
            {rep.maxActive > src.config.rules.wipLimit ? `진행 중이 한때 ${rep.maxActive}개까지 열렸어요. 한도는 ${src.config.rules.wipLimit}개예요.` : `진행 중은 한도 ${src.config.rules.wipLimit}개 안에서 움직였어요.`}
          </li>
          {arrived > done && <li>끝낸 일보다 들어온 일이 많았어요 ({done}장 끝냄, {arrived}장 들어옴).</li>}
        </ul>
      </section>
      <div className="retro-grid">
        <div className="rg-main">
          <TimeSection report={report} config={src.config} state={src.state} title="이 날 한 업무" totals={false} />
        </div>
        <aside className="rg-side">
          {prevText && (
            <section className="pinned" aria-label="어제 정한 것">
              <div className={`pin-note ${prevKept ? `kept-${prevKept}` : ''}`}>
                <span className="k">어제 정한 것</span>
                <p>{prevText}</p>
                <div className="kept" role="group" aria-label="지켰나요">
                  {(['kept', 'partly', 'missed'] as const).map((k) => (
                    <button key={k} type="button" className={`kept-${k}`} aria-pressed={prevKept === k} aria-label={KEPT_LABEL[k]} title={KEPT_LABEL[k]} onClick={() => void store.dispatch({ type: 'dayChecked', day: day - DAY, result: k })}>
                      {k === 'kept' ? <IconCheck size={16} stroke={3} /> : k === 'partly' ? <IconTriangle size={14} stroke={2.6} /> : <IconX size={16} stroke={3} />}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}
          <HoldCard report={report} />
          <StopCard report={report} />
          <article className="tcard">
            <h3>한도 넘김 {overrides.length}</h3>
            <OverrideList items={overrides} state={src.state} />
          </article>
          <Adjust key={day} week={day} daily initial={todayNote?.type === 'dayNoted' ? todayNote.text : ''} disabled={false} />
        </aside>
      </div>
    </>
  )
}

const hrs = (ms: number) => Math.round((ms / 3_600_000) * 10) / 10

function DayMetrics({ day, now, src }: { day: number; now: number; src: Src }) {
  const offs = [6, 5, 4, 3, 2, 1, 0]
  const days = offs.map((i) => timeReport(src.events, src.state, src.config, day - i * DAY, day - i * DAY + DAY, now))
  const reps = offs.map((i) => weekReport(src.events, src.state, src.config, day - i * DAY, now, DAY))
  const r = days[6]
  const prev = days[5]
  const w = reps[6]
  const wPrev = reps[5]
  const labels = days.map((d) => short(d.start))
  const doneOf = (x: TimeReport) => x.cards.filter((c) => c.done).length
  const arrived = (start: number) => src.events.filter((e) => e.type === 'created' && e.at >= start && e.at < start + DAY && src.state.cards[e.id]).length
  const eff = effOf(r)
  const flow = (x: WeekReport) => (x.flowTimeMedian == null ? null : Math.round(x.flowTimeMedian * 24 * 10) / 10)
  const parents = new Set(Object.values(src.state.cards).flatMap((c) => (c.parentId ? [c.parentId] : [])))
  const touched = r.cards.map((c) => src.state.cards[c.id]).filter(Boolean)
  const kinds = new Map<string, { name: string; color: string; n: number }>()
  touched.forEach((c) => {
    const k = src.config.colors.find((x) => x.id === c.colorId)
    const g = kinds.get(k?.id ?? 'none') ?? { name: k?.name ?? '색 없음', color: k?.color ?? PAPER, n: 0 }
    g.n++
    kinds.set(k?.id ?? 'none', g)
  })
  const aging = Object.values(src.state.cards)
    .filter((c) => !parents.has(c.id) && ['active', 'waiting'].includes(src.config.statuses.find((x) => x.id === c.statusId)?.meaning ?? ''))
    .sort((a, b) => a.enteredAt - b.enteredAt)
    .slice(0, 5)
  return (
    <section className="block">
      <header className="block-h">
        <h2>일간 지표</h2>
      </header>
      <div className="metrics2">
        <Metric name="끝낸 일" ask="얼마나 끝냈나" value={<CountUp value={doneOf(r)} />} unit="장" delta={<Delta now={doneOf(r)} prev={doneOf(prev)} better="up" unit="장" than="어제" />}>
          <TrendArea name="끝낸 일" labels={labels} values={days.map(doneOf)} fmt={(v) => `${v}장`} />
        </Metric>
        <Metric name="들어온 일" ask="새로 붙인 카드" value={<CountUp value={arrived(day)} />} unit="장" tone={arrived(day) > doneOf(r) && arrived(day) > 0 ? 'bad' : ''} delta={<Delta now={arrived(day)} prev={arrived(day - DAY)} better="down" unit="장" than="어제" />}>
          <TrendArea name="들어온 일" labels={labels} values={offs.map((i) => arrived(day - i * DAY))} fmt={(v) => `${v}장`} />
        </Metric>
        <Metric name="작업 시간" ask="실제로 손댄 시간" value={hrs(r.active)} unit="h" delta={<Delta now={hrs(r.active)} prev={hrs(prev.active)} better="up" unit="h" than="어제" />}>
          <TrendArea name="작업 시간" labels={labels} values={days.map((d) => hrs(d.active))} fmt={(v) => `${v}h`} />
        </Metric>
        <Metric name="업무 효율성" ask="작업과 대기 중 작업 비율" value={eff == null ? '–' : eff} unit={eff == null ? undefined : '%'} delta={<Delta now={eff} prev={effOf(prev)} better="up" unit="%" than="어제" />}>
          <TrendArea name="업무 효율성" labels={labels} values={days.map(effOf)} fmt={(v) => `${v}%`} />
        </Metric>
        <Metric name="동시 진행" ask="시작하고 안 끝난 일이 가장 많을 때" value={<CountUp value={w.maxLoad} />} unit="장" tone={w.maxActive > src.config.rules.wipLimit ? 'bad' : ''} delta={<Delta now={w.maxLoad} prev={wPrev.maxLoad} better="down" unit="장" than="어제" />}>
          <TrendArea name="동시 진행" labels={labels} values={reps.map((x) => x.maxLoad)} fmt={(v) => `${v}장`} />
        </Metric>
        <Metric name="걸린 시간" ask="이날 끝낸 일의 시작부터 끝까지" value={flow(w) == null ? '–' : flow(w)} unit={flow(w) == null ? undefined : 'h'} delta={<Delta now={flow(w)} prev={flow(wPrev)} better="down" unit="h" than="어제" />}>
          <TrendArea name="걸린 시간" labels={labels} values={reps.map(flow)} fmt={(v) => `${v}h`} />
        </Metric>
        <Metric name="홀딩" ask="다른 업무로 끊긴 횟수" value={<CountUp value={r.holds} />} unit="번" delta={<Delta now={r.holds} prev={prev.holds} better="down" unit="번" than="어제" />}>
          <TrendArea name="홀딩" labels={labels} values={days.map((d) => d.holds)} fmt={(v) => `${v}번`} />
        </Metric>
        <Metric name="계획에 없던 업무" ask="이날 끼어든 카드" value={<CountUp value={w.interruptions.length} />} unit="장" delta={<Delta now={w.interruptions.length} prev={wPrev.interruptions.length} better="down" unit="장" than="어제" />}>
          <TrendArea name="계획에 없던 업무" labels={labels} values={reps.map((x) => x.interruptions.length)} fmt={(v) => `${v}장`} />
        </Metric>
      </div>
      <div className="thief-grid">
        <HoldCard report={r} />
        <StopCard report={r} />
        <LaneCard report={r} state={src.state} config={src.config} />
        <article className="tcard">
          <h3>일 종류</h3>
          {kinds.size ? (
            <ul className="rows">
              {[...kinds.values()]
                .sort((a, b) => b.n - a.n)
                .map((g) => (
                  <li key={g.name}>
                    <span className="t">
                      <i className="kind-sw" style={{ background: g.color }} aria-hidden="true" />
                      {g.name}
                    </span>
                    <span className="v">{g.n}장</span>
                  </li>
                ))}
            </ul>
          ) : (
            <p className="none">손댄 카드가 없어요.</p>
          )}
        </article>
        <article className="tcard">
          <h3>오래 진행 중인 일</h3>
          {aging.length ? (
            <ul className="rows">
              {aging.map((c) => (
                <li key={c.id}>
                  <span className="t">{c.title}</span>
                  <span className="d">{src.config.statuses.find((x) => x.id === c.statusId)?.name}</span>
                  <span className="v">{daysSince(c.enteredAt, now) ? `${daysSince(c.enteredAt, now)}일` : '오늘'}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="none">진행 중인 일이 없어요.</p>
          )}
        </article>
      </div>
    </section>
  )
}

function OverrideList({ items, state, withDate = false }: { items: WeekReport['overrides']; state: BoardState; withDate?: boolean }) {
  const { removeOverride } = useActions()
  if (!items.length) return <p className="none">한도를 지켰어요.</p>
  return (
    <ul className="rows ov-rows">
      {items.map((o) => (
        <li key={`${o.id}:${o.at}`}>
          <span className="t">
            {o.over && <span className="ov-at">{o.over}</span>}
            {o.reason}
          </span>
          <span className="d">
            {state.cards[o.id]?.title ?? ''}
            {withDate && `, ${fmtDate(o.at)}`}
          </span>
          <button type="button" className="ov-x" aria-label="이 기록 지우기" title="지우기" onClick={() => void removeOverride(o.id, o.at)}>
            ×
          </button>
        </li>
      ))}
    </ul>
  )
}

function StopCard({ report }: { report: TimeReport }) {
  const rows = report.stops
  return (
    <article className="tcard">
      <h3>
        멈춘 시간{report.wait > 0 && <small> {fmtHours(report.wait)}</small>}
      </h3>
      {rows.length ? (
        <ul className="rows">
          {rows.map((x) => (
            <li key={x.reason || '__none'}>
              <span className="t">{x.reason || '이유 없음'}</span>
              <span className="d">{fmtHours(x.ms)}</span>
              <span className="v">{x.n}장</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="none">멈춘 일이 없어요.</p>
      )}
    </article>
  )
}

function HoldCard({ report }: { report: TimeReport }) {
  const rows = report.reasons
  return (
    <article className="tcard">
      <h3>
        홀딩 {report.holds}번{report.holdMs > 0 && <small> {fmtHours(report.holdMs)}</small>}
      </h3>
      {rows.length ? (
        <ul className="rows">
          {rows.map((x) => (
            <li key={x.reason || '__none'}>
              <span className="t">{x.reason || '사유 없음'}</span>
              {x.ms > 0 && <span className="d">{fmtHours(x.ms)}</span>}
              <span className="v">{x.n}번</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="none">홀딩된 일이 없어요.</p>
      )}
    </article>
  )
}

function LaneCard({ report, state, config }: { report: TimeReport; state: BoardState; config: Config }) {
  const groups = new Map<string, { name: string; active: number; wait: number; holds: number; done: number }>()
  for (const c of report.cards) {
    const lane = config.lanes.find((l) => l.id === state.cards[c.id]?.laneId)
    const key = lane?.id ?? '__none'
    const g = groups.get(key) ?? { name: lane?.name ?? '레인 없음', active: 0, wait: 0, holds: 0, done: 0 }
    g.active += c.active
    g.wait += c.wait
    g.holds += c.holds
    if (c.done) g.done++
    groups.set(key, g)
  }
  const rows = [...groups.values()].filter((g) => g.active + g.wait > 0 || g.holds || g.done).sort((a, b) => b.active + b.wait - (a.active + a.wait))
  const max = Math.max(1, ...rows.map((g) => g.active + g.wait))
  return (
    <article className="tcard">
      <h3>레인별 시간</h3>
      {rows.length ? (
        <ul className="lane-rows">
          {rows.map((g) => (
            <li key={g.name}>
              <span className="t">{g.name}</span>
              <span className="tt-bar" aria-hidden="true">
                <i className="k-active" style={{ width: `${(g.active / max) * 100}%` }} />
                <i className="k-wait" style={{ width: `${(g.wait / max) * 100}%` }} />
              </span>
              <span className="h">
                {fmtHours(g.active + g.wait)}
                {g.done > 0 && <DoneCheck />}
                {g.done > 0 && g.done}
                {g.holds > 0 && <span className="lane-holds">● {g.holds}</span>}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="none">기록이 없어요.</p>
      )}
    </article>
  )
}
