import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  daysAgo,
  decimalsIn,
  formatDate,
  formatExcess,
  formatLimits,
  formatTime,
  parseNumber,
  setTimeZone,
  today,
  todayInWords,
} from '../src/format'
import { changes, merge } from '../src/pages/draft'
import { firstOf } from '../src/pages/HomePage'
import { judge } from '../src/pages/InspectionPage'
import { withGaps } from '../src/pages/ReportsPage'
import { isWithin, placeOn, rulerOf } from '../src/ui/gauge'
import { details } from '../src/ui/History'

const shaft = { lowerLimit: 19.98, upperLimit: 20.02 }

describe('reading a number', () => {
  it.each([
    ['20.02', 20.02],
    ['20,02', 20.02],
    [' -3 ', -3],
    ['0', 0],
  ])('reads %j', (text, number) => expect(parseNumber(text)).toBe(number))

  it.each(['', '20.', '1.000,5', '1e3', '0x10', 'Infinity', '20 mm'])('refuses %j', (text) =>
    expect(parseNumber(text)).toBeNull(),
  )
})

it.each([
  ['20', 0],
  ['20.00', 2],
  ['20,010 ', 3],
  ['yes', 0],
])('counts the decimals of %j', (text, decimals) => expect(decimalsIn(text)).toBe(decimals))

/** The tests run in New York. In Tokyo it is already the next year when Rome still has the old one. */
describe('the time of the factory', () => {
  afterEach(() => {
    vi.useRealTimers()
    setTimeZone('America/New_York')
  })

  it.each([
    ['Europe/Rome', '2026-12-31', 'Thursday 31 December', '31 Dec 2026, 16:30'],
    ['Asia/Tokyo', '2027-01-01', 'Friday 1 January', '1 Jan 2027, 00:30'],
  ])('counts in %s, wherever the computer is', (zone, date, words, moment) => {
    vi.useFakeTimers({ now: new Date('2026-12-31T15:30:00Z') })
    setTimeZone(zone)
    expect(today()).toBe(date)
    expect(todayInWords().replace(',', '')).toBe(words)
    expect(formatTime('2026-12-31T15:30:00Z')).toBe(moment)
  })

  it('counts days back over a change of the clocks', () => {
    vi.useFakeTimers({ now: new Date('2026-03-29T22:30:00Z') })
    setTimeZone('Europe/Rome')
    expect(today()).toBe('2026-03-30')
    expect(daysAgo(1)).toBe('2026-03-29')
    expect(daysAgo(30)).toBe('2026-02-28')
  })

  it('falls back to the computer when the browser does not know the name', () => {
    vi.useFakeTimers({ now: new Date('2027-01-01T02:00:00Z') })
    setTimeZone('No/Where')
    expect(today()).toBe('2026-12-31')
  })
})

describe('limits', () => {
  it('include their own values', () => {
    expect(isWithin(19.98, shaft)).toBe(true)
    expect(isWithin(20.02, shaft)).toBe(true)
    expect(isWithin(20.021, shaft)).toBe(false)
    expect(isWithin(19.979, shaft)).toBe(false)
  })

  it('may be missing on one side', () => {
    expect(isWithin(-100, { lowerLimit: null, upperLimit: 0.8 })).toBe(true)
    expect(isWithin(0.81, { lowerLimit: null, upperLimit: 0.8 })).toBe(false)
    expect(isWithin(57.4, { lowerLimit: 58, upperLimit: null })).toBe(false)
  })

  it('are written in words', () => {
    expect(formatLimits({ ...shaft, unit: 'mm' })).toBe('19.98 to 20.02 mm')
    expect(formatLimits({ lowerLimit: 58, upperLimit: null, unit: 'HRC' })).toBe('at least 58 HRC')
    expect(formatLimits({ lowerLimit: null, upperLimit: 0, unit: 'mm' })).toBe('at most 0 mm')
    expect(formatLimits({ lowerLimit: null, upperLimit: null, unit: null })).toBe('Yes or no')
  })
})

describe('a value outside its limits', () => {
  const diameter = { ...shaft, unit: 'mm' }
  it.each([
    [20.031, '0.011 mm over the limit'],
    [19.9799, '0.0001 mm below the limit'],
    [20.02, null],
    [19.98, null],
  ])('%d misses them by %j', (value, words) => expect(formatExcess(value, diameter)).toBe(words))

  it('has only one limit to miss', () => {
    expect(formatExcess(57.4, { lowerLimit: 58, upperLimit: null, unit: 'HRC' })).toBe('0.6 HRC below the limit')
    expect(formatExcess(99, { lowerLimit: 58, upperLimit: null, unit: 'HRC' })).toBeNull()
  })
})

describe('the ruler', () => {
  it('has the tolerance in the middle half', () => {
    expect(placeOn(rulerOf(shaft), 19.98)).toBeCloseTo(25)
    expect(placeOn(rulerOf(shaft), 20)).toBeCloseTo(50)
    expect(placeOn(rulerOf(shaft), 20.02)).toBeCloseTo(75)
  })

  it('never lets a value leave the page', () => {
    expect(placeOn(rulerOf(shaft), 500)).toBe(99)
    expect(placeOn(rulerOf(shaft), -500)).toBe(1)
  })

  it('shows a value outside where it really is', () => {
    expect(placeOn(rulerOf(shaft), 20.031)).toBeCloseTo(88.75)
  })

  it('works when both limits are the same', () => {
    const exact = { lowerLimit: 5, upperLimit: 5 }
    expect(placeOn(rulerOf(exact, [5]), 5)).toBeCloseTo(50)
    expect(placeOn(rulerOf(exact, [6]), 6)).toBeGreaterThan(75)
  })

  it('has its only limit in the middle, and room for what was measured', () => {
    const hardness = { lowerLimit: 58, upperLimit: null }
    const ruler = rulerOf(hardness, [57.4, 61])
    expect(placeOn(ruler, 58)).toBeCloseTo(50)
    expect(placeOn(ruler, 57.4)).toBeLessThan(50)
    expect(placeOn(ruler, 61)).toBeLessThan(90)
  })
})

describe('judging an entry', () => {
  const base = { id: 'c1', name: 'Diameter', sampleSize: 1, unit: null }
  const measured = { ...base, ...shaft, kind: 'NUMERIC' as const }
  const yesOrNo = { ...base, lowerLimit: null, upperLimit: null, kind: 'ATTRIBUTE' as const }

  it.each([
    ['', 'empty'],
    ['20,01', 'conforms'],
    ['20.03', 'fails'],
    ['about 20', 'unreadable'],
    ['20.00001', 'unreadable'],
    ['19.9900', 'conforms'],
    ['100000000', 'unreadable'],
  ])('finds that %j is %s', (text, judgement) => expect(judge(measured, text)).toBe(judgement))

  it('does not treat an unanswered question as an answer', () => {
    expect(judge(yesOrNo, '')).toBe('empty')
    expect(judge(yesOrNo, 'yes')).toBe('conforms')
    expect(judge(yesOrNo, 'no')).toBe('fails')
  })
})

describe('what is not saved yet', () => {
  it('does not depend on the order of typing or on the way a number is written', () => {
    expect(changes(1, { a: '20.0', b: '19.9' }, { b: '19,9', a: ' 20,0' })).toEqual({})
  })
  it('includes a value that was measured more exactly', () => {
    expect(changes(1, { a: '20' }, { a: '20.00' })).toEqual({ a: { version: 1, base: '20', mine: '20.00' } })
  })
  it('includes new, changed and emptied fields, each with the value it started from', () => {
    expect(changes(1, { a: '20', b: '19.9' }, { a: '', b: '19.8', c: 'yes' })).toEqual({
      a: { version: 1, base: '20', mine: '' },
      b: { version: 1, base: '19.9', mine: '19.8' },
      c: { version: 1, base: '', mine: 'yes' },
    })
  })
})

describe('a draft and newer saved values', () => {
  const draft = (base: string, mine: string) => ({ a: { version: 1, base, mine } })

  it.each([
    ['nobody else has changed it', '20', '20.1', '20.0', '20.1'],
    ['nobody else has measured it', '', '20.1', '', '20.1'],
    ['both have typed the same', '20', '20.1', '20,10', '20,10'],
    ['only this person has said how exact it is', '20', '20.00', '20', '20.00'],
    ['only this person has emptied it', '20', '', '20', ''],
  ])('are put together when %s', (_, base, mine, saved, expected) => {
    expect(merge(2, { a: saved }, draft(base, mine))).toEqual({ entries: { a: expected }, conflicts: {} })
  })

  it.each([
    ['both have changed it', '20', '20.1', '20.2'],
    ['both have measured it first', '', '20.1', '20.2'],
    ['one has changed and the other removed it', '20', '20.1', ''],
    ['one has emptied and the other changed it', '20', '', '20.2'],
  ])('need a decision when %s', (_, base, mine, saved) => {
    expect(merge(2, { a: saved }, draft(base, mine))).toEqual({ entries: { a: saved }, conflicts: draft(base, mine) })
  })

  it('leave the fields alone that are not in the draft', () => {
    expect(merge(2, { a: '20', b: '5' }, draft('20', '20.1')).entries).toEqual({ a: '20.1', b: '5' })
  })
})
it('a calendar date does not move to the day before', () => {
  // West of Greenwich, midnight in UTC is still yesterday.
  expect(new Date('2026-01-01T00:00:00Z').getDate()).toBe(31)
  expect(formatDate('2026-01-01')).toBe('1 Jan 2026')
})

it('the history shows what people wrote, not identifiers', () => {
  expect(details({ lotId: 'a-1', lotNumber: '26-1', disposition: 'USE_AS_IS', reason: null })).toBe(
    'Lot number: 26-1\nDisposition: Use as is',
  )
  expect(
    details({
      account: 'olga@example.com',
      before: { fullName: 'Olga', role: 'OPERATOR', active: true },
      after: { fullName: 'Olga', role: 'ENGINEER', active: false },
    }),
  ).toBe('Account: olga@example.com\nRole: Operator, now Quality engineer\nActive: Yes, now No')
})

it('the history does not repeat a text that the page already shows', () => {
  const decided = { disposition: 'REWORK', reason: 'Enough material left' }
  expect(details(decided, ['Enough material left', null])).toBe('Disposition: Rework')
  expect(details(decided, ['Another reason'])).toBe('Disposition: Rework\nReason: Enough material left')
})

it('a month without a lot keeps its place on the time axis', () => {
  const row = (month: string) => ({ month, inspected: 2, rejected: 1 })
  expect(withGaps([row('2025-11-01'), row('2026-02-01')])).toEqual([
    row('2025-11-01'),
    { month: '2025-12-01', inspected: 0, rejected: 0 },
    { month: '2026-01-01', inspected: 0, rejected: 0 },
    row('2026-02-01'),
  ])
  expect(withGaps([])).toEqual([])
})

it('the first page names a few records and counts the others', () => {
  expect(firstOf(['a'], 1)).toBe('a')
  expect(firstOf(['a', 'b', 'c'], 3)).toBe('a, b, c')
  expect(firstOf(['a', 'b', 'c', 'd'], 60)).toBe('a, b and 58 more')
  expect(firstOf([], 2)).toBe('')
})
