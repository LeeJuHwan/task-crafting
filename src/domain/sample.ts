import { defaultConfig, type Config, type Meaning, type WorkEvent } from './types'
import { DAY, dayStart } from './time'

export const SAMPLE_CONFIG: Config = {
  ...defaultConfig(),
  statuses: [
    { id: 's-queue', name: 'To do', meaning: 'queue', limit: 5 },
    { id: 's-active', name: 'In progress', meaning: 'active' },
    { id: 's-wait', name: 'In review', meaning: 'waiting' },
    { id: 's-done', name: 'Done', meaning: 'done' },
    { id: 's-park', name: 'Backlog', meaning: 'parked' },
  ],
  groups: [
    { id: 'g-work', name: 'Work', wipLimit: 4 },
    { id: 'g-learn', name: 'Learning', wipLimit: 2 },
  ],
  lanes: [
    { id: 'l-unplanned', name: 'Unplanned', groupId: 'g-work' },
    { id: 'l-project', name: 'Projects', groupId: 'g-work' },
    { id: 'l-ops', name: 'Maintenance', groupId: 'g-work' },
    { id: 'l-study', name: 'Study', groupId: 'g-learn' },
  ],
  colors: [
    { id: 'c-dev', name: 'Dev', color: '#f7da4d' },
    { id: 'c-review', name: 'Review', color: '#8ccbf5' },
    { id: 'c-ops', name: 'Ops', color: '#ffae5c' },
    { id: 'c-cx', name: 'CX', color: '#f78cbb' },
    { id: 'c-improve', name: 'Improve', color: '#b6e36a' },
    { id: 'c-learn', name: 'Learning', color: '#c4a8ff' },
  ],
  priorities: [
    { id: 'p-1', name: 'P1' },
    { id: 'p-2', name: 'P2' },
    { id: 'p-3', name: 'P3' },
  ],
  marks: [
    { id: 'm-int', name: 'Unplanned', meaning: 'unplanned' },
    { id: 'm-block', name: 'Blocked', meaning: 'blocked' },
    { id: 'm-refund', name: 'Refunds', meaning: 'none' },
  ],
}

type Step = [day: number, meaning: Meaning, who?: string, reason?: string]
interface Ex {
  t: string
  c: string
  int?: boolean
  steps: Step[]
  blocking?: string
  marks?: string[]
  after?: number[]
  ref?: string
  dots?: number
  p?: 1 | 2 | 3
  lane?: string
}
const S: Ex[] = [
  { t: 'Design new refund policy', c: 'c-dev', steps: [[-27, 'queue'], [-26, 'active'], [-6, 'done']], marks: ['m-refund'] },
  { t: 'Skip zero-amount payments in reconciliation', c: 'c-dev', steps: [[-24, 'queue'], [-23, 'active'], [-21, 'waiting', 'Finance team'], [-20, 'done']] },
  { t: 'Block manual cancel on 90% refunds', c: 'c-dev', steps: [[-24, 'queue'], [-22, 'active', '', 'Faster to do alongside the design'], [-20, 'done']] },
  { t: 'Answer partner onboarding question', c: 'c-cx', int: true, steps: [[-26, 'active', '', 'Store is waiting'], [-26, 'done']] },
  { t: 'Lock down actuator endpoints', c: 'c-ops', int: true, steps: [[-17, 'active', '', 'Security issue in production'], [-17, 'done']] },
  { t: 'Set up shared test environment', c: 'c-improve', steps: [[-25, 'queue'], [-19, 'active'], [-18, 'waiting', 'Review by Alex'], [-17, 'done']] },
  { t: 'Document DDL approval flow', c: 'c-improve', steps: [[-20, 'queue'], [-19, 'active', '', 'Wanted it done before the weekend'], [-16, 'done']] },
  { t: 'Decide how to document APIs', c: 'c-dev', steps: [[-14, 'queue'], [-13, 'active'], [-13, 'done']] },
  { t: 'Clean up 10 dormant accounts', c: 'c-cx', int: true, steps: [[-12, 'active', '', 'Urgent request from CX'], [-12, 'done']] },
  { t: 'Tune DB memory alert threshold', c: 'c-ops', int: true, steps: [[-13, 'active'], [-13, 'waiting', 'DBA check'], [-11, 'done']] },
  { t: 'Investigate failed notifications', c: 'c-cx', int: true, steps: [[-11, 'active', '', 'Store waiting'], [-11, 'waiting', 'Vendor reply'], [-4, 'done']] },
  { t: 'Report ETL disk at 80%', c: 'c-ops', int: true, steps: [[-10, 'active'], [-10, 'done']] },
  { t: 'Renew SSL certificate', c: 'c-ops', dots: 2, steps: [[-18, 'queue'], [-12, 'active'], [-12, 'waiting', 'Certificate authority'], [-11, 'active'], [-4, 'done']] },
  { t: 'Answer cert question while on leave', c: 'c-ops', int: true, steps: [[-6, 'active', '', 'Request during vacation'], [-6, 'done']] },
  { t: 'Upload email logo to CDN', c: 'c-ops', int: true, steps: [[-5, 'active'], [-5, 'done']] },
  { t: 'Grant DB access to new hire', c: 'c-ops', int: true, steps: [[-4, 'active'], [-4, 'done']] },
  { t: 'Revamp PR template', c: 'c-improve', steps: [[-5, 'queue'], [-5, 'active'], [-5, 'done']] },
  { t: 'Admin refund policy API', p: 1, c: 'c-dev', ref: 'TASK-116', dots: 3, steps: [[-6, 'queue'], [-5, 'active'], [-2, 'waiting', 'Review by Sam']], marks: ['m-refund'], after: [0] },
  { t: 'Partner refund policy API', p: 2, c: 'c-dev', ref: 'TASK-114', dots: 1, steps: [[-6, 'queue'], [-5, 'active', '', 'Same feature, doing them together'], [-2, 'waiting', 'Three reviewers']], marks: ['m-refund'], after: [0] },
  { t: 'Review payment type PR', p: 1, c: 'c-review', steps: [[-11, 'queue']], blocking: 'Jordan' },
  { t: 'Review cancellation API', p: 3, c: 'c-review', steps: [[-3, 'queue']], blocking: 'Alex' },
  { t: 'Apply DDL to production', p: 3, c: 'c-ops', steps: [[-4, 'queue']] },
  { t: 'Seller refund policy API', p: 2, c: 'c-dev', ref: 'TASK-113', steps: [[-6, 'queue']], marks: ['m-refund'], after: [17] },
  { t: 'Change refund policy', p: 2, c: 'c-dev', steps: [[-6, 'queue'], [-5, 'active']] },
  { t: 'Migrate k8s secrets', c: 'c-ops', steps: [[-24, 'queue'], [-23, 'active'], [-9, 'parked']] },
  { t: 'Read Making Work Visible, ch. 4', c: 'c-learn', lane: 'l-study', steps: [[-4, 'queue'], [-3, 'active']] },
  { t: 'Prepare mentoring questions', c: 'c-learn', lane: 'l-study', steps: [[-5, 'queue'], [-4, 'active'], [-2, 'waiting', 'Mentoring session']] },
  { t: 'Kotlin coroutines course', c: 'c-learn', lane: 'l-study', steps: [[-6, 'queue']] },
  { t: 'Finish JPA study notes', c: 'c-learn', lane: 'l-study', steps: [[-9, 'queue'], [-8, 'active'], [-5, 'done']] },
]

const statusFor = (m: Meaning) => SAMPLE_CONFIG.statuses.find((s) => s.meaning === m)!.id

export function sampleEvents(now: number): WorkEvent[] {
  const base = dayStart(now)
  const out: WorkEvent[] = []
  S.forEach((x, ci) => {
    const id = 'ex' + ci
    const marks = [...(x.int ? ['m-int'] : []), ...(x.marks ?? [])]
    x.steps.forEach(([d, meaning, who, reason], si) => {
      const at = base + d * DAY + (9 * 60 + ci * 9 + si * 40) * 60_000
      if (si === 0) {
        const startIn: Meaning = meaning === 'parked' ? 'parked' : 'queue'
        const laneId = x.lane ?? (x.int ? 'l-unplanned' : x.c === 'c-ops' ? 'l-ops' : 'l-project')
        out.push({ type: 'created', at: at - 60_000, id, title: x.t, colorId: x.c, marks, priorityId: x.p ? `p-${x.p}` : null, laneId, statusId: statusFor(startIn), meaning: startIn })
        if (startIn === meaning) return
      }
      out.push({ type: 'moved', at, id, to: statusFor(meaning), meaning, waitingOn: meaning === 'waiting' ? who : undefined, reason: reason || undefined })
    })
    const patchAt = base + x.steps[0][0] * DAY + 14 * 3_600_000
    if (x.blocking) out.push({ type: 'edited', at: patchAt, id, patch: { blocking: x.blocking } })
    if (x.after) out.push({ type: 'edited', at: patchAt + 60_000, id, patch: { after: x.after.map((n) => 'ex' + n) } })
    if (x.marks?.includes('m-refund') && ci !== 0) out.push({ type: 'edited', at: patchAt + 120_000, id, patch: { parentId: 'ex' + S.findIndex((y) => y.t === 'Change refund policy') } })
    if (x.ref) out.push({ type: 'edited', at: patchAt + 180_000, id, patch: { ref: x.ref } })
    for (let k = 0; k < (x.dots ?? 0); k++) out.push({ type: 'interrupted', at: base + x.steps[x.steps.length - 1][0] * DAY + 13 * 3_600_000 + k * 600_000, id })
  })
  return out.sort((a, b) => a.at - b.at)
}
