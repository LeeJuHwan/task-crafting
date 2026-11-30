import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { replay } from '../domain/reduce'
import { SAMPLE_CONFIG, sampleEvents } from '../domain/sample'
import { canCount, colorOf } from '../domain/marks'
import { DAY, daysSince, fmtDate, weekStart } from '../domain/time'
import { PAPER, type Card, type Config, type WorkEvent } from '../domain/types'
import type { BoardState } from '../domain/reduce'
import { weekReport, type WeekReport } from '../domain/weekly'
import { useBoard } from '../store/boardStore'
import { useApp } from './context'
import { Timeline } from '@/components/ui/timeline'
import { Donut, TrendArea } from '@/components/ui/charts'
import { CountUp } from '@/components/ui/count-up'
import { TextGenerate } from '@/components/ui/text-generate'

const days = (n: number) => (n < 1 ? '하루 안' : `${Math.floor(n)}일`)
const pctOf = (r: WeekReport) => (r.done.length ? Math.round((r.planned / r.done.length) * 100) : null)
const short = (t: number) => {
  const d = new Date(t)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

/** 지난주와 비교한 변화 태그. 좋아진 쪽은 초록, 나빠진 쪽은 빨강 */
function Delta({ now, prev, better, unit = '' }: { now: number | null; prev: number | null; better: 'up' | 'down'; unit?: string }) {
  if (now == null || prev == null) return <span className="dtag">지난주 기록 없음</span>
  const d = Math.round((now - prev) * 10) / 10
  if (d === 0) return <span className="dtag">지난주와 같음</span>
  const good = d > 0 === (better === 'up')
  return (
    <span className={`dtag ${good ? 'good' : 'bad'}`} title={`지난주 ${prev}${unit}`}>
      <span aria-hidden="true">{d > 0 ? '▲' : '▼'}</span> {Math.abs(d)}
      {unit}
      <small>지난주 대비</small>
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

/** 이름과 값을 한 줄로. 값은 오른쪽 알약 */
function KV({ k, v, tone }: { k: string; v: ReactNode; tone?: 'good' | 'bad' | 'warn' | '' }) {
  return (
    <div className="kv">
      <span>{k}</span>
      <b className={tone ?? ''}>{v}</b>
    </div>
  )
}

export function Review({ mode }: { mode: 'retro' | 'metrics' }) {
  const { store } = useApp()
  const snap = useBoard(store)
  const [sample, setSample] = useState(false)
  const [offset, setOffset] = useState<number | null>(null)
  const now = Date.now()

  const src = useMemo(() => {
    if (!sample) return { events: snap.events, state: snap.state, config: snap.config }
    const events = sampleEvents(now)
    return {
      events,
      state: replay(events, SAMPLE_CONFIG),
      config: SAMPLE_CONFIG,
    }
  }, [sample, snap, now])

  const thisWeek = weekStart(now)
  // 이번 주에 끝낸 일이 아직 없고 지난주에는 있으면, 처음에는 지난주를 보여 준다
  const autoOffset = weekReport(src.events, src.state, src.config, thisWeek, now).done.length === 0 && weekReport(src.events, src.state, src.config, thisWeek - 7 * DAY, now).done.length > 0 ? 1 : 0
  const off = offset ?? autoOffset
  const start = thisWeek - off * 7 * DAY
  const weeks = [3, 2, 1, 0].map((i) => weekReport(src.events, src.state, src.config, start - i * 7 * DAY, now))
  const r = weeks[3]
  const prev = weeks[2]
  const limit = src.config.rules.wipLimit
  const hasHistory = snap.events.length > 0
  const title = mode === 'retro' ? '회고' : '지표'

  const head = (
    <header className="pg-head">
      <h1>{title}</h1>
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
      <span className="sp" />
      {sample ? (
        <span className="sample-tag">
          예시 4주를 보고 있어요
          <button type="button" onClick={() => setSample(false)}>
            {hasHistory ? '내 기록 보기' : '닫기'}
          </button>
        </span>
      ) : (
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            setSample(true)
            setOffset(null)
          }}
        >
          예시 4주로 미리 보기
        </button>
      )}
    </header>
  )

  if (!sample && !hasHistory) {
    return (
      <>
        {head}
        <div className="rv-empty2">
          <h2>아직 돌아볼 기록이 없어요</h2>
          <p>보드에서 스티키를 붙이고 옮기면 그 기록으로 한 주의 흐름이 쌓여요.</p>
          <div className="acts">
            <a className="btn pri" href="#board">
              보드로 가기
            </a>
            <button className="btn" type="button" onClick={() => setSample(true)}>
              예시 4주로 미리 보기
            </button>
          </div>
        </div>
      </>
    )
  }

  const countsUnplanned = canCount(src.config, 'unplanned')
  const reflections = src.events.filter((e): e is Extract<typeof e, { type: 'reflected' }> => e.type === 'reflected')
  const noteFor = (week: number) => [...reflections].reverse().find((e) => e.week === week)?.text ?? ''
  const prevNote = noteFor(r.start - 7 * DAY)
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
  // 기다린 것을 이유별로 묶는다 (예: 코드리뷰 3장, 평균 2.5일)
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

  // 이번 주에 나타난 시간 도둑을 문장으로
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
      text: r.done.length ? '흐름이 안정적이었어요. 다음 주 할 일 순서만 확인하세요.' : '이 주에 끝낸 일이 아직 없어요. 진행 중인 일부터 끝내 보세요.',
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
                    {x.thief && <span className="thief-tag">{x.thief}</span>}
                    <TextGenerate key={r.start + x.text} text={x.text} delay={i * 0.12} />
                  </li>
                ))}
              </ul>
            </section>

            <div className="retro-grid">
              <div className="rg-main">
                <WeekLog events={src.events} state={src.state} config={src.config} start={r.start} />
              </div>
              <aside className="rg-side">
                {prevNote && (
                  <section className="pinned" aria-label="지난주에 정한 것">
                    <div className="pin-note">
                      <span className="k">지난주에 정한 것</span>
                      <p>{prevNote}</p>
                    </div>
                  </section>
                )}

                <section className="block">
                  <header className="block-h">
                    <h2>방치된 업무 {neglected.length}</h2>
                    <p>7일 넘게 같은 칸에 있는 일이에요. 책은 카드마다 10분짜리 짧은 회의를 잡아 끝내거나 버리라고 해요.</p>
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

                <Adjust key={r.start + (sample ? 's' : '')} week={r.start} initial={noteFor(r.start)} disabled={sample} />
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
                    <p>끝낸 일이 걸린 시간 중 실제로 손댄 시간의 비율이에요. 책의 흐름 효율성이에요.</p>
                  </div>
                  <Delta now={r.efficiency == null ? null : Math.round(r.efficiency * 100)} prev={prev.efficiency == null ? null : Math.round(prev.efficiency * 100)} better="up" unit="%p" />
                </header>
                <div className="hbody">
                  <Donut
                    label="업무 효율성"
                    center={r.efficiency == null ? '–' : <CountUp value={Math.round(r.efficiency * 100)} suffix="%" />}
                    sub="효율성"
                    parts={[
                      {
                        name: '작업',
                        value: r.activeDays,
                        color: 'var(--f-series)',
                      },
                      {
                        name: '대기',
                        value: r.waitDays,
                        color: 'var(--f-bad)',
                      },
                    ]}
                  />
                  <div className="kvs">
                    <KV k="작업한 시간" v={r.efficiency == null ? '–' : `${r.activeDays.toFixed(1)}일`} />
                    <KV k="기다린 시간" v={r.efficiency == null ? '–' : `${r.waitDays.toFixed(1)}일`} tone={r.waitDays > r.activeDays ? 'bad' : ''} />
                    <KV
                      k="가장 오래 기다린 것"
                      v={waitGroups[0] ? `${waitGroups[0].who} ${days(waitGroups[0].max)}` : '없음'}
                      tone={waitGroups[0] && waitGroups[0].max >= src.config.rules.remindAfterDays ? 'warn' : ''}
                    />
                    <p className="hnote">
                      {r.efficiency == null
                        ? '작업 중을 거쳐 끝낸 일이 생기면 계산돼요.'
                        : r.efficiency < 0.4
                          ? '일한 시간보다 기다린 시간이 길어요. 아래 의존성과 대기 표에서 무엇을 기다렸는지 보세요.'
                          : '기다림보다 일한 시간이 길었어요.'}
                    </p>
                  </div>
                </div>
              </article>
              <article className="hcard">
                <header>
                  <div>
                    <h2>흐름 분배</h2>
                    <p>끝낸 일이 어떤 종류였나. 색이 한쪽으로 쏠리면 그 일이 시간을 가져간 거예요.</p>
                  </div>
                </header>
                {r.done.length ? (
                  <div className="hbody">
                    <Donut
                      label="흐름 분배"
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
                <h2>흐름 지표</h2>
                <p>일이 얼마나 빨리, 막힘 없이 흘렀는지 봐요. 그래프는 최근 4주예요. 점에 마우스를 올리면 그 주 값이 보여요.</p>
              </header>
              <div className="metrics2">
                <Metric name="흐름 속도" ask="얼마나 끝냈나" value={<CountUp value={r.done.length} />} unit="장" delta={<Delta now={r.done.length} prev={prev.done.length} better="up" unit="장" />}>
                  <TrendArea name="흐름 속도" labels={wl} values={weeks.map((w) => w.done.length)} fmt={(v) => `${v}장`} />
                </Metric>
                <Metric
                  name="흐름 타임"
                  ask="시작부터 끝까지 며칠 걸렸나"
                  value={r.flowTimeMedian == null ? '–' : r.flowTimeMedian < 1 ? '당일' : r.flowTimeMedian.toFixed(1)}
                  unit={r.flowTimeMedian != null && r.flowTimeMedian >= 1 ? '일' : undefined}
                  delta={
                    <Delta now={r.flowTimeMedian == null ? null : Math.round(r.flowTimeMedian * 10) / 10} prev={prev.flowTimeMedian == null ? null : Math.round(prev.flowTimeMedian * 10) / 10} better="down" unit="일" />
                  }
                >
                  <TrendArea name="흐름 타임" labels={wl} values={weeks.map((w) => (w.flowTimeMedian == null ? null : Math.round(w.flowTimeMedian * 10) / 10))} fmt={(v) => (v < 1 ? '당일' : `${v}일`)} />
                </Metric>
                <Metric
                  name="업무 효율성"
                  ask="걸린 시간 중 실제로 일한 비율"
                  value={r.efficiency == null ? '–' : <CountUp value={Math.round(r.efficiency * 100)} />}
                  unit={r.efficiency == null ? undefined : '%'}
                  tone={r.efficiency != null && r.efficiency < 0.4 ? 'bad' : ''}
                  delta={<Delta now={r.efficiency == null ? null : Math.round(r.efficiency * 100)} prev={prev.efficiency == null ? null : Math.round(prev.efficiency * 100)} better="up" unit="%p" />}
                >
                  <TrendArea name="업무 효율성" labels={wl} values={weeks.map((w) => (w.efficiency == null ? null : Math.round(w.efficiency * 100)))} fmt={(v) => `${v}%`} />
                </Metric>
                <Metric
                  name="흐름 부하"
                  ask="시작하고 안 끝난 일이 가장 많을 때"
                  value={<CountUp value={r.maxLoad} />}
                  unit="장"
                  tone={r.maxActive > limit ? 'bad' : ''}
                  delta={<Delta now={r.maxLoad} prev={prev.maxLoad} better="down" unit="장" />}
                >
                  <TrendArea name="흐름 부하" labels={wl} values={weeks.map((w) => w.maxLoad)} fmt={(v) => `${v}장`} />
                </Metric>
              </div>
            </section>

            <section className="block">
              <header className="block-h">
                <h2>4주 동안 끝낸 스티키</h2>
                <p>한 장이 끝낸 일 하나예요. 색이 한쪽으로 쏠리면 그 종류의 일이 시간을 가져간 거예요.</p>
              </header>
              <div className="piles2">
                {weeks.map((w, i) => (
                  <button key={w.start} type="button" className="pile2" aria-pressed={i === 3} onClick={() => setOffset(off + (3 - i))} aria-label={`${short(w.start)} 주, 끝낸 일 ${w.done.length}장`}>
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
                <p>책의 다섯 시간 도둑 중 기록으로 잴 수 있는 것들이에요. 무엇이 내 시간을 가져갔는지 봐요.</p>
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
                  {r.overrides.length ? (
                    <ul className="rows">
                      {r.overrides.map((o) => (
                        <li key={o.at}>
                          <span className="t">{o.reason}</span>
                          <span className="d">
                            {src.state.cards[o.id]?.title}, {fmtDate(o.at)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="none">한도를 지켰어요.</p>
                  )}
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
                <article className="tcard">
                  <h3>다른 업무로 홀딩된 횟수 {r.interruptCount}</h3>
                  {r.interruptTop.length ? (
                    <ul className="rows">
                      {r.interruptTop.map((x) => (
                        <li key={x.id}>
                          <span className="t">{src.state.cards[x.id]?.title}</span>
                          <span className="v">{x.n}번</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="none">홀딩된 일이 없어요.</p>
                  )}
                </article>
              </div>
            </section>
          </>
        )}
      </div>
    </>
  )
}

/** 피드백과 측정으로 배운 것을 기반으로 조정하기: 다음 주에 바꿀 것을 적어 둔다 */
function Adjust({ week, initial, disabled }: { week: number; initial: string; disabled: boolean }) {
  const { store, toast } = useApp()
  const [text, setText] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const ref = useRef<HTMLTextAreaElement>(null)
  const dirty = text.trim() !== saved.trim()
  useEffect(() => {
    const t = ref.current
    if (!t) return
    t.style.height = 'auto'
    t.style.height = t.scrollHeight + 'px'
  }, [text])
  const save = async () => {
    if (disabled || !dirty) return
    await store.dispatch({ type: 'reflected', week, text: text.trim() })
    setSaved(text.trim())
    toast('다음 주 회고 맨 위에 붙여 둘게요')
  }
  return (
    <section className="block" aria-labelledby="adj-t">
      <header className="block-h">
        <h2 id="adj-t">다음 주에 바꿀 것</h2>
        <p>위의 시간 도둑 중 하나를 골라 한 가지만 바꿔 보세요. 적어 둔 것은 다음 주 회고 맨 위에 다시 붙어요.</p>
      </header>
      <div className="adjust-note">
        <label className="k" htmlFor="adj-in">
          다음 주에 해 볼 것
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
              <button type="button" onClick={save}>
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

const WD = ['일', '월', '화', '수', '목', '금', '토']

/** 한 주 동안 한 업무를 요일별로 보여 준다. 이동 기록에서 그날 무엇을 했는지 읽는다. */
function WeekLog({ events, state, config, start }: { events: WorkEvent[]; state: BoardState; config: Config; start: number }) {
  const days = Array.from({ length: 7 }, (_, i) => start + i * DAY)
  const statusName = (id: string) => config.statuses.find((s) => s.id === id)?.name ?? ''
  type Entry = { id: string; acts: string[]; done: boolean; alert: boolean }
  const byDay = days.map((d) => {
    const map = new Map<string, Entry>()
    for (const e of events) {
      if (e.at < d || e.at >= d + DAY) continue
      if (!('id' in e) || !state.cards[e.id]) continue
      let act = ''
      let done = false
      let alert = false
      if (e.type === 'created') act = `${statusName(e.statusId)}에 붙임`
      else if (e.type === 'moved') {
        if (e.meaning === 'active') act = '시작'
        else if (e.meaning === 'waiting') act = e.waitingOn ? `대기: ${e.waitingOn}` : '대기'
        else if (e.meaning === 'done') {
          act = '끝냄'
          done = true
        } else if (e.meaning === 'queue') act = `${statusName(e.to)}로`
        else if (e.meaning === 'parked') act = `${statusName(e.to)}로`
        if (e.reason) {
          act += ', 한도 넘김'
          alert = true
        }
      } else if (e.type === 'interrupted') {
        act = '다른 업무로 홀딩'
        alert = true
      } else continue
      const en = map.get(e.id) ?? {
        id: e.id,
        acts: [],
        done: false,
        alert: false,
      }
      if (!en.acts.includes(act)) en.acts.push(act)
      en.done ||= done
      en.alert ||= alert
      map.set(e.id, en)
    }
    return [...map.values()]
  })
  const touched = new Set(byDay.flat().map((e) => e.id)).size
  const finished = new Set(
    byDay
      .flat()
      .filter((e) => e.done)
      .map((e) => e.id),
  ).size
  const visibleDays = days.map((d, i) => ({ d, list: byDay[i] })).filter(({ d, list }) => list.length > 0 || ![0, 6].includes(new Date(d).getDay()))
  return (
    <section className="block" aria-labelledby="log-t">
      <header className="block-h">
        <h2 id="log-t">이 주에 한 업무</h2>
        <p>
          손댄 일 {touched}장, 끝낸 일 {finished}장. ‘끝냄’ 도장이 찍힌 게 끝낸 일이에요.
        </p>
      </header>
      {touched === 0 ? (
        <p className="none">이 주에는 기록이 없어요.</p>
      ) : (
        <Timeline
          data={visibleDays
            .filter(({ list }) => list.length > 0)
            .map(({ d, list }) => {
              const dt = new Date(d)
              return {
                key: String(d),
                title: `${WD[dt.getDay()]}요일`,
                sub: `${dt.getMonth() + 1}/${dt.getDate()}, ${list.length}장`,
                content: (
                  <div className="log-cards">
                    {list.map((en) => {
                      const c = state.cards[en.id]
                      return (
                        <div key={en.id} className={`log-card ${en.done ? 'done' : ''}`} style={{ background: colorOf(c, config) }}>
                          <div className="t">{c.title}</div>
                          <div className={`a ${en.alert ? 'alert' : ''}`}>{en.acts.join(', ')}</div>
                        </div>
                      )
                    })}
                  </div>
                ),
              }
            })}
        />
      )}
    </section>
  )
}
