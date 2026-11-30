/** 받침에 따라 '으로'/'로'를 붙인다. ㄹ 받침은 '로'. */
export function ro(word: string): string {
  const ch = word.trim().slice(-1)
  const code = ch.charCodeAt(0) - 0xac00
  if (code < 0 || code > 11171) return `${word}(으)로`
  const jong = code % 28
  return word + (jong === 0 || jong === 8 ? '로' : '으로')
}
