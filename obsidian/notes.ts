import { normalizePath, TFile, type App } from 'obsidian'
import { t } from '../src/i18n'
import { replay } from '../src/domain/reduce'
import { canCount } from '../src/domain/marks'
import { DAY, weekStart } from '../src/domain/time'
import { KEPT_LABEL, type Card } from '../src/domain/types'
import { weekReport } from '../src/domain/weekly'
import { effOf, fmtHours, timeReport } from '../src/domain/tracking'
import type { BoardStore } from '../src/store/boardStore'

const safe = (s: string) => s.replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || t('이름 없음')

async function ensureFolder(app: App, dir: string) {
  const parts = normalizePath(dir).split('/')
  for (let i = 1; i <= parts.length; i++) {
    const p = parts.slice(0, i).join('/')
    if (!app.vault.getAbstractFileByPath(p)) await app.vault.createFolder(p)
  }
}

export async function openCardNote(app: App, root: string, card: Card, store: BoardStore) {
  const existing = card.notePath ? app.vault.getAbstractFileByPath(card.notePath) : null
  let file = existing instanceof TFile ? existing : null
  if (!file) {
    const dir = normalizePath(`${root}/cards`)
    await ensureFolder(app, dir)
    let path = normalizePath(`${dir}/${safe(card.title)}.md`)
    for (let n = 2; app.vault.getAbstractFileByPath(path); n++) path = normalizePath(`${dir}/${safe(card.title)} ${n}.md`)
    const { config } = store.get()
    const status = config.statuses.find((s) => s.id === card.statusId)?.name ?? ''
    const body = [
      '---',
      `flow-id: ${card.id}`,
      card.ref ? `ref: ${card.ref}` : null,
      `status: ${status}`,
      `created: ${new Date(card.createdAt).toISOString().slice(0, 10)}`,
      '---',
      '',
      `# ${card.title}`,
      '',
      card.note ? card.note + '\n' : '',
    ]
      .filter((x) => x != null)
      .join('\n')
    file = await app.vault.create(path, body)
    await store.dispatch({ type: 'edited', id: card.id, patch: { notePath: file.path } })
  }
  await app.workspace.getLeaf('tab').openFile(file)
}

export function isoWeek(t: number): string {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7))
  const y = d.getFullYear()
  const jan4 = new Date(y, 0, 4)
  const w = 1 + Math.round(((d.getTime() - jan4.getTime()) / DAY - 3 + ((jan4.getDay() + 6) % 7)) / 7)
  return `${y}-W${String(w).padStart(2, '0')}`
}

const md = (at: number) => {
  const d = new Date(at)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

export async function writeRetroNote(app: App, root: string, store: BoardStore, week: number) {
  const { events, config } = store.get()
  const state = replay(events, config)
  const now = Date.now()
  const r = weekReport(events, state, config, weekStart(week), now)
  const counts = canCount(config, 'unplanned')
  const pct = r.done.length ? Math.round((r.planned / r.done.length) * 100) : null
  const adjust = [...events].reverse().find((e) => e.type === 'reflected' && e.week === r.start)
  const prev = [...events].reverse().find((e) => e.type === 'reflected' && e.week === r.start - 7 * DAY)
  const keptEv = [...events].reverse().find((e) => e.type === 'reflectionChecked' && e.week === r.start - 7 * DAY)
  const kept = keptEv && keptEv.type === 'reflectionChecked' ? keptEv.result : null
  const limit = config.rules.wipLimit
  const hold = timeReport(events, state, config, r.start, r.end, now)
  const lines = [
    t('<!-- flow:start TaskCrafting이 쓰는 부분이에요. 아래쪽에 자유롭게 덧붙이세요 -->'),
    t('# {from} – {to} 회고', { from: md(r.start), to: md(r.end - 1) }),
    '',
    prev && prev.type === 'reflected' && prev.text ? `> ${t('지난주에 정한 것: {text}', { text: prev.text })}${kept ? ` (${KEPT_LABEL[kept]})` : ''}\n` : null,
    t('## 숫자'),
    t('- 끝낸 일: {n}장', { n: r.done.length }),
    counts ? t('- 계획한 업무: {pct} (계획에 없던 업무 {n}장)', { pct: pct == null ? '–' : pct + '%', n: r.unplanned }) : null,
    t('- 작업 중 최대: {max}/{limit}', { max: r.maxActive, limit }) + (r.overrides.length ? t(', 한도 넘김 {n}번', { n: r.overrides.length }) : ''),
    t('- 업무 효율성: {eff} (작업 {active}, 대기 {wait})', { eff: effOf(hold) == null ? '–' : effOf(hold) + '%', active: fmtHours(hold.active), wait: fmtHours(hold.wait) }),
    t('- 걸린 시간 중앙값: {v}', { v: r.flowTimeMedian == null ? '–' : fmtHours(r.flowTimeMedian * DAY) }),
    t('- 다른 업무로 홀딩: {n}번', { n: hold.holds }) +
      (hold.reasons.some((x) => x.reason) ? ` (${hold.reasons.filter((x) => x.reason).map((x) => t('{reason} {n}번', { reason: x.reason, n: x.n })).join(', ')})` : ''),
    '',
    t('## 끝낸 일'),
    ...(r.done.length ? r.done.map((c) => `- ${c.notePath ? `[[${c.notePath.replace(/\.md$/, '')}|${c.title}]]` : c.title}`) : [t('- 없음')]),
    '',
    r.overrides.length ? t('## 한도를 넘긴 이유') : null,
    ...r.overrides.map((o) => `- ${o.reason} (${state.cards[o.id]?.title ?? ''})`),
    r.overrides.length ? '' : null,
    t('## 다음 주에 바꿀 것'),
    adjust && adjust.type === 'reflected' && adjust.text ? adjust.text : '-',
    '<!-- flow:end -->',
  ]
    .filter((x) => x != null)
    .join('\n')

  const dir = normalizePath(`${root}/reviews`)
  await ensureFolder(app, dir)
  const path = normalizePath(`${dir}/${isoWeek(r.start)}.md`)
  const f = app.vault.getAbstractFileByPath(path)
  if (f instanceof TFile) {
    await app.vault.process(f, (old) => {
      const a = old.indexOf('<!-- flow:start')
      const b = old.indexOf('<!-- flow:end -->')
      if (a < 0 || b < 0) return lines + '\n\n' + old
      return old.slice(0, a) + lines + old.slice(b + '<!-- flow:end -->'.length)
    })
  } else {
    await app.vault.create(path, lines + '\n')
  }
  return path
}
