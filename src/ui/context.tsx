import { createContext, useContext } from 'react'
import type { BoardStore } from '../store/boardStore'
import type { Host } from '../host'

export interface AskOptions {
  title: string
  body: string
  value?: string
  suggestions?: string[]
  ok: string
  optional?: boolean
}

export interface HoldNote {
  reason: string
  minutes: number | null
}

export interface OverOptions {
  sub: string
  cardIds: string[]
  allowReason: boolean
}

export type OverChoice = { swap: string } | { reason: string }

export interface AppApi {
  store: BoardStore
  host: Host
  ask: (o: AskOptions) => Promise<string | null>
  askOver: (o: OverOptions) => Promise<OverChoice | null>
  askHoldNote: (suggestions: string[], initial: HoldNote) => Promise<HoldNote | null>
  toast: (msg: string, action?: { label: string; run: () => void }) => void
  confirm: (o: { title: string; body: string; ok: string; danger?: boolean }) => Promise<boolean>
  openCard: (id: string | null) => void
  selectedCard: string | null
  shakeActive: () => void
}

export const AppCtx = createContext<AppApi | null>(null)

export function useApp(): AppApi {
  const v = useContext(AppCtx)
  if (!v) throw new Error('AppCtx missing')
  return v
}

