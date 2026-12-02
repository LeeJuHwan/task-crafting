import { getLang } from '../i18n'

export function ro(word: string): string {
  if (getLang() === 'en') return word
  const ch = word.trim().replace(/[’'"”)\]]+$/, '').slice(-1)
  const code = ch.charCodeAt(0) - 0xac00
  if (code < 0 || code > 11171) return `${word}(으)로`
  const jong = code % 28
  return word + (jong === 0 || jong === 8 ? '로' : '으로')
}

export function eul(word: string): string {
  if (getLang() === 'en') return word
  const ch = word.trim().replace(/[’'"”)\]]+$/, '').slice(-1)
  const code = ch.charCodeAt(0) - 0xac00
  if (code < 0 || code > 11171) return `${word}을(를)`
  return word + (code % 28 === 0 ? '를' : '을')
}
