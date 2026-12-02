import board from './board'
import card from './card'
import core from './core'
import review from './review'
import rules from './rules'

export const EN: Record<string, string> = { ...core, ...board, ...card, ...review, ...rules }
