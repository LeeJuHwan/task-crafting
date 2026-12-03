import { t } from '../i18n'

export type Meaning = 'queue' | 'active' | 'waiting' | 'done' | 'parked'

export type Kind = 'planned' | 'unplanned'

export interface StickyColor {
  id: string
  name: string
  color: string
}

export type MarkMeaning = 'none' | 'unplanned' | 'blocked'

export interface Mark {
  id: string
  name: string
  meaning: MarkMeaning
  emoji?: string
}

export const PALETTE: { name: string; color: string }[] = [
  { get name() { return t('노랑') }, color: '#f7da4d' },
  { get name() { return t('레몬') }, color: '#fbef8a' },
  { get name() { return t('주황') }, color: '#ffae5c' },
  { get name() { return t('살구') }, color: '#ffc9a3' },
  { get name() { return t('코랄') }, color: '#ff9a8a' },
  { get name() { return t('분홍') }, color: '#f78cbb' },
  { get name() { return t('장미') }, color: '#f9b8d0' },
  { get name() { return t('보라') }, color: '#c4a8ff' },
  { get name() { return t('라일락') }, color: '#dcc8ff' },
  { get name() { return t('파랑') }, color: '#86a8ff' },
  { get name() { return t('하늘') }, color: '#8ccbf5' },
  { get name() { return t('청록') }, color: '#6fd3dc' },
  { get name() { return t('민트') }, color: '#7fe0c8' },
  { get name() { return t('연두') }, color: '#b6e36a' },
  { get name() { return t('올리브') }, color: '#d4dc8a' },
  { get name() { return t('모래') }, color: '#e2d7bd' },
  { get name() { return t('구름') }, color: '#d9dde3' },
  { get name() { return t('종이') }, color: '#f6f3ea' },
]
export const PAPER = '#ece6d3'
export const LEGACY_UNPLANNED = 'm-unplanned'

export interface Status {
  id: string
  name: string
  meaning: Meaning
  limit?: number
  /** Optional dot color shown next to the column name. Older configs leave it out. */
  color?: string
}

export interface LaneGroup {
  id: string
  name: string
  wipLimit: number
}

export interface Lane {
  id: string
  name: string
  groupId?: string
  archived?: boolean
  archivedAt?: number
}

export interface Priority {
  id: string
  name: string
}

export interface Rules {
  wipLimit: number
  remindAfterDays: number
  priorityRule?: string
  workHours?: WorkHours
  expedite?: { priorityId: string | null; limit: number }
}

export interface WorkHours {
  start: number
  end: number
  weekends: boolean
}

export const DEFAULT_WORK_HOURS: WorkHours = { start: 9, end: 18, weekends: false }

export interface Config {
  statuses: Status[]
  rules: Rules
  colors: StickyColor[]
  marks: Mark[]
  lanes: Lane[]
  groups?: LaneGroup[]
  priorities: Priority[]
}

export interface Card {
  id: string
  title: string
  colorId: string | null
  marks: string[]
  priorityId: string | null
  after: string[]
  laneId: string | null
  parentId: string | null
  ref: string
  due: string
  interrupts: number
  holdSince?: number | null
  statusId: string
  waitingOn: string
  blocking: string
  note: string
  notePath?: string
  emoji?: string
  createdAt: number
  enteredAt: number
  doneAt: number | null
}

export type EditablePatch = Partial<Pick<Card, 'title' | 'waitingOn' | 'blocking' | 'note' | 'colorId' | 'marks' | 'after' | 'laneId' | 'parentId' | 'ref' | 'due' | 'priorityId' | 'notePath' | 'emoji'>> & { kind?: Kind }

export type WorkEvent =
  | { type: 'created'; at: number; id: string; title: string; kind?: Kind; colorId?: string | null; marks?: string[]; priorityId?: string | null; laneId?: string | null; statusId: string; meaning: Meaning; index?: number; waitingOn?: string }
  | { type: 'moved'; at: number; id: string; to: string; meaning: Meaning; index?: number; reason?: string; over?: string; waitingOn?: string; laneId?: string | null }
  | { type: 'reordered'; at: number; statusId: string; ids: string[] }
  | { type: 'edited'; at: number; id: string; patch: EditablePatch }
  | { type: 'deleted'; at: number; id: string; snapshot?: Card; index?: number }
  | { type: 'restored'; at: number; id: string; snapshot: Card; index: number }
  | { type: 'interrupted'; at: number; id: string; reason?: string; minutes?: number; timed?: boolean }
  | { type: 'interruptNoted'; at: number; id: string; of: number; reason?: string; minutes?: number }
  | { type: 'interruptRemoved'; at: number; id: string; of: number }
  | { type: 'interruptEnded'; at: number; id: string; of: number }
  | { type: 'overrideRemoved'; at: number; id: string; of: number }
  | { type: 'reflected'; at: number; week: number; text: string }
  | { type: 'reflectionChecked'; at: number; week: number; result: Kept }
  | { type: 'dayNoted'; at: number; day: number; text: string }
  | { type: 'dayChecked'; at: number; day: number; result: Kept }

export type Kept = 'kept' | 'partly' | 'missed'
export const KEPT_LABEL: Record<Kept, string> = {
  get kept() {
    return t('지켰어요')
  },
  get partly() {
    return t('반쯤')
  },
  get missed() {
    return t('못 지켰어요')
  },
}

export type StoredEvent = WorkEvent & { seq: number }

export const MEANINGS: { key: Meaning; name: string }[] = [
  { key: 'queue', get name() { return t('시작 전') } },
  { key: 'active', get name() { return t('작업 중') } },
  { key: 'waiting', get name() { return t('대기') } },
  { key: 'done', get name() { return t('완료') } },
  { key: 'parked', get name() { return t('백로그') } },
]

/** A fresh board's config, with status names in the current language. Saved boards keep their own names. */
export function defaultConfig(): Config {
  return {
    statuses: [
      { id: 's-queue', name: t('할 일'), meaning: 'queue' },
      { id: 's-active', name: t('진행 중'), meaning: 'active' },
      { id: 's-wait', name: t('대기'), meaning: 'waiting' },
      { id: 's-done', name: t('완료'), meaning: 'done' },
      { id: 's-park', name: t('백로그'), meaning: 'parked' },
    ],
    rules: { wipLimit: 2, remindAfterDays: 3 },
    colors: [],
    marks: [],
    lanes: [],
    priorities: [],
  }
}
