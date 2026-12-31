import { language, t, type Language } from './language'

const dates = (locale: string, day: Intl.DateTimeFormatOptions) => ({
  day: new Intl.DateTimeFormat(locale, day),
  moment: new Intl.DateTimeFormat(locale, { ...day, hour: '2-digit', minute: '2-digit' }),
  weekday: new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }),
  shortMonth: new Intl.DateTimeFormat(locale, { month: 'short' }),
  longMonth: new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }),
})
const inLanguage: Record<Language, ReturnType<typeof dates>> = {
  en: dates('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
  tr: dates('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' }),
}

/** For a calendar date such as "2026-12-31". It is the same day everywhere, so no time zone is involved. */
export function formatDate(date: string) {
  const [year, month, dayOfMonth] = date.split('-').map(Number)
  return inLanguage[language].day.format(new Date(year ?? 0, (month ?? 1) - 1, dayOfMonth))
}

export function formatTime(instant: string) {
  return inLanguage[language].moment.format(new Date(instant))
}

export const formatWeekday = (date: Date) => inLanguage[language].weekday.format(date)
export const formatMonth = (date: Date) => inLanguage[language].longMonth.format(date)
export const formatShortMonth = (date: Date) => inLanguage[language].shortMonth.format(date)

export function isoDate(date: Date) {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

export function daysAgo(days: number) {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return isoDate(date)
}

/** Reads "20.02" and "20,02". Returns null for anything that is not a plain number. */
export function parseNumber(text: string): number | null {
  const clean = text.trim().replace(',', '.')
  return /^-?\d+(\.\d+)?$/.test(clean) ? Number(clean) : null
}

/** A number that is written down already, with the decimal sign of the language. Any other text stays as it is. */
export const localNumber = (text: string) =>
  language === 'tr' && parseNumber(text) !== null ? text.replace('.', ',') : text

/** @param decimals how many of them, also when the last ones are zero. Without it only as many as there are */
export const formatNumber = (number: number, decimals?: number) =>
  localNumber(decimals === undefined ? String(number) : number.toFixed(decimals))

export function formatLimits(c: { lowerLimit: number | null; upperLimit: number | null; unit: string | null }) {
  const withUnit = (limit: number) => `${formatNumber(limit)} ${c.unit}`
  if (c.lowerLimit !== null && c.upperLimit !== null)
    return t.format.between(formatNumber(c.lowerLimit), withUnit(c.upperLimit))
  if (c.lowerLimit !== null) return t.format.atLeast(withUnit(c.lowerLimit))
  if (c.upperLimit !== null) return t.format.atMost(withUnit(c.upperLimit))
  return t.format.yesOrNo
}

/** By how much a value misses its limits, or null if it does not. */
export function formatExcess(
  value: number,
  c: { lowerLimit: number | null; upperLimit: number | null; unit: string | null },
) {
  // Values and limits have at most 4 decimals. More of them come only from the way computers subtract.
  const by = (difference: number) => `${formatNumber(Number(difference.toFixed(4)))} ${c.unit}`
  if (c.upperLimit !== null && value > c.upperLimit) return t.format.over(by(value - c.upperLimit))
  if (c.lowerLimit !== null && value < c.lowerLimit) return t.format.below(by(c.lowerLimit - value))
  return null
}
