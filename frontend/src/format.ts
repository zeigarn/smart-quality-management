import { language, t, type Language } from './language'

const dates = (locale: string, day: Intl.DateTimeFormatOptions) => ({
  day: new Intl.DateTimeFormat(locale, day),
  shortMonth: new Intl.DateTimeFormat(locale, { month: 'short' }),
  longMonth: new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }),
})
const inLanguage: Record<Language, ReturnType<typeof dates>> = {
  en: dates('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
  tr: dates('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' }),
}

/** All that depends on the time zone. Without one it is that of the computer. */
const clockIn = (timeZone?: string) => {
  const moments = (locale: string, day: Intl.DateTimeFormatOptions) => ({
    moment: new Intl.DateTimeFormat(locale, { ...day, hour: '2-digit', minute: '2-digit', timeZone }),
    weekday: new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone }),
  })
  return {
    en: moments('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
    tr: moments('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' }),
    // Sweden writes dates as "2026-12-31".
    iso: new Intl.DateTimeFormat('sv-SE', { timeZone }),
  }
}
let clock = clockIn()

/** The pages show the time of the factory, as the server does. Someone elsewhere may already have the next day. */
export function setTimeZone(timeZone: string) {
  try {
    clock = clockIn(timeZone)
  } catch {
    // Java knows a few names that a browser does not, for example "UTC+2".
    clock = clockIn()
  }
}

/** For a calendar date such as "2026-12-31". It is the same day everywhere, so no time zone is involved. */
export function formatDate(date: string) {
  const [year, month, dayOfMonth] = date.split('-').map(Number)
  return inLanguage[language].day.format(new Date(year ?? 0, (month ?? 1) - 1, dayOfMonth))
}

export function formatTime(instant: string) {
  return clock[language].moment.format(new Date(instant))
}

export const formatMonth = (date: Date) => inLanguage[language].longMonth.format(date)
export const formatShortMonth = (date: Date) => inLanguage[language].shortMonth.format(date)

/** Today at the factory, such as "2026-12-31". */
export const today = () => clock.iso.format(new Date())
export const todayInWords = () => clock[language].weekday.format(new Date())

export function daysAgo(days: number) {
  const date = new Date(today())
  date.setUTCDate(date.getUTCDate() - days)
  return date.toISOString().slice(0, 10)
}

/** Reads "20.02" and "20,02". Returns null for anything that is not a plain number. */
export function parseNumber(text: string): number | null {
  const clean = text.trim().replace(',', '.')
  return /^-?\d+(\.\d+)?$/.test(clean) ? Number(clean) : null
}

/** How exactly a number was written: 2 for "20.00". */
export const decimalsIn = (text: string) => (/[.,](\d+)\s*$/.exec(text)?.[1] ?? '').length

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
