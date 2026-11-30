/** 도구가 이해하는 상태의 의미. 사용자의 상태 이름은 자유지만, 계산은 이 다섯 가지로만 한다. */
export type Meaning = 'queue' | 'active' | 'waiting' | 'done' | 'parked'

/** 옛 기록 호환용. 새 기록은 표시(marks)로 계획/끼어듦을 구분한다. */
export type Kind = 'planned' | 'unplanned'

/** 사용자가 만드는 스티키 색. 이름과 색은 자유. */
export interface StickyColor {
  id: string
  name: string
  color: string
}

/** 표시가 계산에서 뜻하는 것. 이름은 자유, 뜻은 이 셋 중 하나. */
export type MarkMeaning = 'none' | 'unplanned' | 'blocked'

export interface Mark {
  id: string
  name: string
  meaning: MarkMeaning
}

export const PALETTE: { name: string; color: string }[] = [
  { name: '노랑', color: '#f7da4d' },
  { name: '분홍', color: '#f78cbb' },
  { name: '하늘', color: '#8ccbf5' },
  { name: '주황', color: '#ffae5c' },
  { name: '연두', color: '#b6e36a' },
  { name: '보라', color: '#c4a8ff' },
  { name: '민트', color: '#7fe0c8' },
  { name: '모래', color: '#e2d7bd' },
]
export const PAPER = '#ece6d3'
export const LEGACY_UNPLANNED = 'm-unplanned'

export interface Status {
  id: string
  name: string
  meaning: Meaning
  /** 이 칸에 둘 수 있는 최대 카드 수. 없으면 제한 없음 */
  limit?: number
}

/** 가로 레인. 일의 흐름(예: 계획에 없던 일, 프로젝트, 유지보수)을 나눈다. */
export interface Lane {
  id: string
  name: string
}

/** 우선순위 등급. 배열 앞쪽이 더 급하다. 예: P1, P2, P3 또는 긴급, 높음, 보통 */
export interface Priority {
  id: string
  name: string
}

export interface Rules {
  /** 의미가 active인 상태들에 동시에 둘 수 있는 카드 수 */
  wipLimit: number
  /** 기다림이 이 일수를 넘으면 리마인드 대상으로 표시 */
  remindAfterDays: number
  /** 할 일 순서를 정하는 내 기준. 보드의 할 일 칸 위에 보인다 */
  priorityRule?: string
}

export interface Config {
  statuses: Status[]
  rules: Rules
  colors: StickyColor[]
  marks: Mark[]
  lanes: Lane[]
  priorities: Priority[]
}

export interface Card {
  id: string
  title: string
  /** 스티키 색. 없으면 기본 종이색 */
  colorId: string | null
  /** 붙인 표시들 */
  marks: string[]
  /** 우선순위 등급. 없으면 등급 없음 */
  priorityId: string | null
  /** 이 일보다 먼저 끝나야 하는 일 (선행 작업) */
  after: string[]
  /** 가로 레인 */
  laneId: string | null
  /** 표제(상위 카드). 하위 카드들의 진행 상태가 표제 카드에 막대로 보인다 */
  parentId: string | null
  /** 카드 ID (예: 티켓 번호) */
  ref: string
  /** 종료일 YYYY-MM-DD, 없으면 빈 문자열 */
  due: string
  /** 다른 업무로 인해 홀딩된 횟수 (책의 분홍 점) */
  interrupts: number
  statusId: string
  /** 내가 기다리는 것 (예: 코드리뷰, DDL 승인) */
  waitingOn: string
  /** 나를 기다리는 사람 */
  blocking: string
  note: string
  /** 연결된 Obsidian 노트 경로. 없으면 빈 문자열 */
  notePath?: string
  createdAt: number
  /** 지금 상태에 들어온 시각 */
  enteredAt: number
  doneAt: number | null
}

export type EditablePatch = Partial<Pick<Card, 'title' | 'waitingOn' | 'blocking' | 'note' | 'colorId' | 'marks' | 'after' | 'laneId' | 'parentId' | 'ref' | 'due' | 'priorityId' | 'notePath'>> & { kind?: Kind }

/** 원본 기록. 보드는 이 기록을 재생해서 만든다. */
export type WorkEvent =
  | { type: 'created'; at: number; id: string; title: string; kind?: Kind; colorId?: string | null; marks?: string[]; priorityId?: string | null; laneId?: string | null; statusId: string; meaning: Meaning; index?: number; waitingOn?: string }
  | { type: 'moved'; at: number; id: string; to: string; meaning: Meaning; index?: number; reason?: string; waitingOn?: string; laneId?: string | null }
  | { type: 'reordered'; at: number; statusId: string; ids: string[] }
  | { type: 'edited'; at: number; id: string; patch: EditablePatch }
  | { type: 'deleted'; at: number; id: string; snapshot?: Card; index?: number }
  | { type: 'restored'; at: number; id: string; snapshot: Card; index: number }
  | { type: 'interrupted'; at: number; id: string }
  /** 회고에서 정한 다음 주 조정. week는 그 주 월요일 0시 */
  | { type: 'reflected'; at: number; week: number; text: string }

export type StoredEvent = WorkEvent & { seq: number }

export const MEANINGS: { key: Meaning; name: string; desc: string }[] = [
  { key: 'queue', name: '시작 전', desc: '약속선을 넘어 하기로 한 일. 순서가 곧 우선순위예요.' },
  { key: 'active', name: '작업 중', desc: '지금 실제로 손대고 있는 일. 흐름 효율성의 작업 시간으로 계산해요.' },
  { key: 'waiting', name: '대기', desc: '시작했지만 리뷰, 승인, 답변을 기다리며 멈춘 일. 흐름 효율성의 대기 시간으로 계산해요.' },
  { key: 'done', name: '완료', desc: '끝난 일. 흐름 속도와 흐름 타임을 계산해요.' },
  { key: 'parked', name: '백로그', desc: '약속선 앞의 후보. 아직 하기로 정하지 않은 일이에요.' },
]

export const DEFAULT_CONFIG: Config = {
  statuses: [
    { id: 's-queue', name: '할 일', meaning: 'queue' },
    { id: 's-active', name: '진행 중', meaning: 'active' },
    { id: 's-wait', name: '대기', meaning: 'waiting' },
    { id: 's-done', name: '완료', meaning: 'done' },
    { id: 's-park', name: '백로그', meaning: 'parked' },
  ],
  rules: { wipLimit: 2, remindAfterDays: 3 },
  colors: [],
  marks: [],
  lanes: [],
  priorities: [],
}
