import { describe, expect, it } from 'vitest'
import { formatDate, formatLimits, parseNumber } from '../src/format'
import { judge } from '../src/pages/InspectionPage'
import { isWithin, needlePosition } from '../src/ui/gauge'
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

describe('the needle of the gauge', () => {
  it('has the tolerance in the middle half', () => {
    expect(needlePosition(19.98, shaft)).toBeCloseTo(25)
    expect(needlePosition(20, shaft)).toBeCloseTo(50)
    expect(needlePosition(20.02, shaft)).toBeCloseTo(75)
  })

  it('stays on the scale', () => {
    expect(needlePosition(500, shaft)).toBe(97)
    expect(needlePosition(-500, shaft)).toBe(3)
  })

  it('works when both limits are the same', () => {
    expect(needlePosition(5, { lowerLimit: 5, upperLimit: 5 })).toBe(50)
    expect(needlePosition(6, { lowerLimit: 5, upperLimit: 5 })).toBeGreaterThan(75)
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
  ])('finds that %j is %s', (text, judgement) => expect(judge(measured, text)).toBe(judgement))

  it('does not treat an unanswered question as an answer', () => {
    expect(judge(yesOrNo, '')).toBe('empty')
    expect(judge(yesOrNo, 'yes')).toBe('conforms')
    expect(judge(yesOrNo, 'no')).toBe('fails')
  })
})

it('a calendar date is the same day in every time zone', () => expect(formatDate('2026-01-01')).toBe('1 Jan 2026'))

it('the history shows what people wrote, not identifiers', () => {
  expect(details({ lotId: 'a-1', lotNumber: '26-1', disposition: 'USE_AS_IS', reason: null })).toBe(
    'Lot number: 26-1\nDisposition: Use as is',
  )
})
