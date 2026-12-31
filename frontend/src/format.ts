const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const moment = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/** For a calendar date such as "2026-12-31". It is the same day everywhere, so no time zone is involved. */
export function formatDate(date: string) {
  const [year, month, dayOfMonth] = date.split('-').map(Number)
  return day.format(new Date(year ?? 0, (month ?? 1) - 1, dayOfMonth))
}

export function formatTime(instant: string) {
  return moment.format(new Date(instant))
}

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

export function formatLimits(c: { lowerLimit: number | null; upperLimit: number | null; unit: string | null }) {
  if (c.lowerLimit !== null && c.upperLimit !== null) return `${c.lowerLimit} to ${c.upperLimit} ${c.unit}`
  if (c.lowerLimit !== null) return `at least ${c.lowerLimit} ${c.unit}`
  if (c.upperLimit !== null) return `at most ${c.upperLimit} ${c.unit}`
  return 'Yes or no'
}
