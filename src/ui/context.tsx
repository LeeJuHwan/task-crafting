import { createContext, useContext } from 'react'
import type { BoardStore } from '../store/boardStore'
import type { Host } from '../host'

export interface AskOptions {
  title: string
  body: string
  value?: string
  /** 전에 쓴 값 추천 */
  suggestions?: string[]
  ok: string
}

export interface AppApi {
  store: BoardStore
  host: Host
  ask: (o: AskOptions) => Promise<string | null>
  toast: (msg: string, action?: { label: string; run: () => void }) => void
  confirm: (o: { title: string; body: string; ok: string; danger?: boolean }) => Promise<boolean>
  openCard: (id: string | null) => void
  shakeActive: () => void
}

export const AppCtx = createContext<AppApi | null>(null)

export function useApp(): AppApi {
  const v = useContext(AppCtx)
  if (!v) throw new Error('AppCtx missing')
  return v
}
