import { EN } from './en'

export type Lang = 'ko' | 'en'
export type LangPref = 'auto' | Lang

let lang: Lang = 'ko'

export const getLang = (): Lang => lang
export const isEn = (): boolean => lang === 'en'

export function setLang(l: Lang) {
  lang = l
}

export function detectLang(code?: string | null): Lang {
  return code && code.toLowerCase().startsWith('ko') ? 'ko' : 'en'
}

type Vars = Record<string, string | number>

/**
 * The Korean source text is the key. English comes from src/i18n/en/*.ts and falls back to Korean.
 * A key may carry a context suffix (`일@unit`); Korean shows the part before `@`.
 * `{name}` placeholders are filled from vars. An English value may hold `one|other`; the form is picked by vars.n.
 */
export function t(key: string, vars?: Vars): string {
  const at = key.indexOf('@')
  const ko = at > 0 ? key.slice(0, at) : key
  let s = ko
  if (lang === 'en') {
    s = EN[key] ?? EN[ko] ?? ko
    if (vars && s.includes('|')) {
      const [one, other] = s.split('|')
      s = vars.n === 1 ? one : other
    }
  }
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s
}

const WD_KO = '일월화수목금토'
const WD_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** 0 = Sunday. ko: 월, en: Mon */
export const weekday = (i: number): string => (lang === 'en' ? WD_EN[i] : WD_KO[i])
/** ko: 12월 7일, en: Dec 7 */
export const monthDay = (d: Date): string => (lang === 'en' ? `${MON_EN[d.getMonth()]} ${d.getDate()}` : `${d.getMonth() + 1}월 ${d.getDate()}일`)
/** ko: 12월 7일 (월), en: Mon, Dec 7 */
export const monthDayWd = (d: Date): string => (lang === 'en' ? `${weekday(d.getDay())}, ${monthDay(d)}` : `${monthDay(d)} (${weekday(d.getDay())})`)
/** ko: 2026년 12월, en: December 2026 */
export const yearMonth = (d: Date): string => (lang === 'en' ? `${MONTH_EN[d.getMonth()]} ${d.getFullYear()}` : `${d.getFullYear()}년 ${d.getMonth() + 1}월`)
/** ko: 2026년 , en: 2026 (prefix for a date outside this year) */
export const yearPrefix = (d: Date): string => (lang === 'en' ? `${d.getFullYear()} ` : `${d.getFullYear()}년 `)
