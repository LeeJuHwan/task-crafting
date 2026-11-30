import { DEFAULT_CONFIG, type Config, type Meaning, type WorkEvent } from './types'
import { DAY, dayStart } from './time'

/** 회고 미리보기용 예시 규칙. 사용자 규칙에는 들어가지 않는다. */
export const SAMPLE_CONFIG: Config = {
  ...DEFAULT_CONFIG,
  statuses: [
    { id: 's-queue', name: '할 일', meaning: 'queue', limit: 5 },
    { id: 's-active', name: '개발 중', meaning: 'active' },
    { id: 's-wait', name: '리뷰 대기', meaning: 'waiting' },
    { id: 's-done', name: '완료', meaning: 'done' },
    { id: 's-park', name: '백로그', meaning: 'parked' },
  ],
  lanes: [
    { id: 'l-unplanned', name: '계획에 없던 업무' },
    { id: 'l-project', name: '프로젝트' },
    { id: 'l-ops', name: '유지보수' },
  ],
  colors: [
    { id: 'c-dev', name: '개발', color: '#f7da4d' },
    { id: 'c-review', name: '리뷰', color: '#8ccbf5' },
    { id: 'c-ops', name: '운영', color: '#ffae5c' },
    { id: 'c-cx', name: 'CX', color: '#f78cbb' },
    { id: 'c-improve', name: '개선', color: '#b6e36a' },
  ],
  priorities: [
    { id: 'p-1', name: '긴급' },
    { id: 'p-2', name: '높음' },
    { id: 'p-3', name: '보통' },
  ],
  marks: [
    { id: 'm-int', name: '계획에 없던 업무', meaning: 'unplanned' },
    { id: 'm-block', name: '막힘', meaning: 'blocked' },
    { id: 'm-refund', name: '환불 정책', meaning: 'none' },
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
}
const S: Ex[] = [
  { t: '결제 환불 정책 변경 설계', c: 'c-dev', steps: [[-27, 'queue'], [-26, 'active'], [-6, 'done']], marks: ['m-refund'] },
  { t: '정산 대사 0원 결제 제외', c: 'c-dev', steps: [[-24, 'queue'], [-23, 'active'], [-21, 'waiting', '정산팀 확인'], [-20, 'done']] },
  { t: '90% 환불 수동 취소 차단', c: 'c-dev', steps: [[-24, 'queue'], [-22, 'active', '', '설계와 같이 보면 빠를 것 같아서'], [-20, 'done']] },
  { t: '파트너 입점 문의 응대', c: 'c-cx', int: true, steps: [[-26, 'active', '', '매장이 기다리는 중'], [-26, 'done']] },
  { t: 'actuator 엔드포인트 막기', c: 'c-ops', int: true, steps: [[-17, 'active', '', '운영 보안 이슈'], [-17, 'done']] },
  { t: '공용 테스트 환경 만들기', c: 'c-improve', steps: [[-25, 'queue'], [-19, 'active'], [-18, 'waiting', '리뷰어 A 리뷰'], [-17, 'done']] },
  { t: 'DDL 승인 흐름 정리', c: 'c-improve', steps: [[-20, 'queue'], [-19, 'active', '', '주말 전에 끝내고 싶어서'], [-16, 'done']] },
  { t: 'API 문서화 방식 정하기', c: 'c-dev', steps: [[-14, 'queue'], [-13, 'active'], [-13, 'done']] },
  { t: '휴면 계정 10건 정리', c: 'c-cx', int: true, steps: [[-12, 'active', '', 'CX 급한 요청'], [-12, 'done']] },
  { t: 'DB 메모리 알림 기준 변경', c: 'c-ops', int: true, steps: [[-13, 'active'], [-13, 'waiting', 'DBA 확인'], [-11, 'done']] },
  { t: '알림톡 발송 실패 확인', c: 'c-cx', int: true, steps: [[-11, 'active', '', '매장 대기 중'], [-11, 'waiting', '외부 업체 답변'], [-4, 'done']] },
  { t: 'ETL 디스크 80% 공유', c: 'c-ops', int: true, steps: [[-10, 'active'], [-10, 'done']] },
  { t: 'SSL 인증서 갱신', c: 'c-ops', dots: 2, steps: [[-18, 'queue'], [-12, 'active'], [-12, 'waiting', '인증기관 발급'], [-11, 'active'], [-4, 'done']] },
  { t: '휴가 중 인증서 문의 안내', c: 'c-ops', int: true, steps: [[-6, 'active', '', '휴가 중 요청'], [-6, 'done']] },
  { t: '메일 로고 CDN 업로드', c: 'c-ops', int: true, steps: [[-5, 'active'], [-5, 'done']] },
  { t: '신규 입사자 DB 권한 부여', c: 'c-ops', int: true, steps: [[-4, 'active'], [-4, 'done']] },
  { t: 'PR 템플릿 개편', c: 'c-improve', steps: [[-5, 'queue'], [-5, 'active'], [-5, 'done']] },
  { t: '관리자 환불 정책 API', p: 1, c: 'c-dev', ref: 'TASK-116', dots: 3, steps: [[-6, 'queue'], [-5, 'active'], [-2, 'waiting', '리뷰어 B 리뷰']], marks: ['m-refund'], after: [0] },
  { t: '파트너 환불 정책 API', p: 2, c: 'c-dev', ref: 'TASK-114', dots: 1, steps: [[-6, 'queue'], [-5, 'active', '', '같은 기능이라 같이 하려고'], [-2, 'waiting', '리뷰어 3명']], marks: ['m-refund'], after: [0] },
  { t: '결제유형 PR 리뷰', p: 1, c: 'c-review', steps: [[-11, 'queue']], blocking: '동료 C' },
  { t: '해지 API 리뷰', p: 3, c: 'c-review', steps: [[-3, 'queue']], blocking: '리뷰어 A' },
  { t: 'DDL 운영 반영', p: 3, c: 'c-ops', steps: [[-4, 'queue']] },
  { t: '판매자 환불 정책 API', p: 2, c: 'c-dev', ref: 'TASK-113', steps: [[-6, 'queue']], marks: ['m-refund'], after: [17] },
  { t: '환불 정책 변경', p: 2, c: 'c-dev', steps: [[-6, 'queue'], [-5, 'active']] },
  { t: 'k8s Secret 이관', c: 'c-ops', steps: [[-24, 'queue'], [-23, 'active'], [-9, 'parked']] },
]

const statusFor = (m: Meaning) => DEFAULT_CONFIG.statuses.find((s) => s.meaning === m)!.id

/** 회고 화면 미리보기용 예시 기록. 저장하지 않는다. */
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
        const laneId = x.int ? 'l-unplanned' : x.c === 'c-ops' ? 'l-ops' : 'l-project'
        out.push({ type: 'created', at: at - 60_000, id, title: x.t, colorId: x.c, marks, priorityId: x.p ? `p-${x.p}` : null, laneId, statusId: statusFor(startIn), meaning: startIn })
        if (startIn === meaning) return
      }
      out.push({ type: 'moved', at, id, to: statusFor(meaning), meaning, waitingOn: meaning === 'waiting' ? who : undefined, reason: reason || undefined })
    })
    const patchAt = base + x.steps[0][0] * DAY + 14 * 3_600_000
    if (x.blocking) out.push({ type: 'edited', at: patchAt, id, patch: { blocking: x.blocking } })
    if (x.after) out.push({ type: 'edited', at: patchAt + 60_000, id, patch: { after: x.after.map((n) => 'ex' + n) } })
    if (x.marks?.includes('m-refund') && ci !== 0) out.push({ type: 'edited', at: patchAt + 120_000, id, patch: { parentId: 'ex' + S.findIndex((y) => y.t === '환불 정책 변경') } })
    if (x.ref) out.push({ type: 'edited', at: patchAt + 180_000, id, patch: { ref: x.ref } })
    for (let k = 0; k < (x.dots ?? 0); k++) out.push({ type: 'interrupted', at: base + x.steps[x.steps.length - 1][0] * DAY + 13 * 3_600_000 + k * 600_000, id })
  })
  return out.sort((a, b) => a.at - b.at)
}
