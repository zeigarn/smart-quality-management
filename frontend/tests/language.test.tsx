import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { formatDate, formatExcess, formatLimits, formatNumber, localNumber } from '../src/format'
import { fromServer, language, preferred, setLanguage, t, useLanguage } from '../src/language'
import { en } from '../src/language/en'
import { tr } from '../src/language/tr'
import { firstOf } from '../src/pages/HomePage'
import { judge } from '../src/pages/InspectionPage'
import { details } from '../src/ui/History'
import { LanguageButton } from '../src/ui/LanguageButton'

afterEach(() => {
  setLanguage('en')
  localStorage.clear()
})

describe('the language at the start', () => {
  it.each([
    [null, ['tr-TR', 'en-US'], 'tr'],
    [null, ['de-DE', 'tr', 'en'], 'tr'],
    [null, ['en-GB', 'tr'], 'en'],
    [null, ['de-DE'], 'en'],
    [null, [], 'en'],
    ['en', ['tr-TR'], 'en'],
    ['tr', ['en-US'], 'tr'],
    ['xx', ['tr-TR'], 'tr'],
  ])('stored %j, browser %j: %s', (stored, browser, expected) => expect(preferred(stored, browser)).toBe(expected))
})

it('a choice changes the page at once, is kept, and is told to the browser', async () => {
  function Page() {
    useLanguage()
    return (
      <>
        <h1>{t.app.lots}</h1>
        <LanguageButton />
      </>
    )
  }
  render(<Page />)
  expect(screen.getByRole('heading')).toHaveTextContent('Lots')
  await userEvent.click(screen.getByRole('button', { name: 'Türkçe' }))
  expect(screen.getByRole('heading')).toHaveTextContent('Partiler')
  expect(document.documentElement.lang).toBe('tr')
  expect(localStorage.getItem('language')).toBe('tr')
  await userEvent.click(screen.getByRole('button', { name: 'English' }))
  expect(screen.getByRole('heading')).toHaveTextContent('Lots')
  expect(language).toBe('en')
})

describe('in Turkish', () => {
  beforeEach(() => setLanguage('tr'))

  it('numbers have a comma', () => {
    expect(formatNumber(20.031)).toBe('20,031')
    expect(formatNumber(20, 2)).toBe('20,00')
    expect(localNumber('20.031')).toBe('20,031')
    expect(localNumber('20.031 mm')).toBe('20.031 mm')
  })

  it.each(['20,031', '20.031'])('a field accepts %s', (text) => {
    const diameter = {
      id: 'c',
      name: 'Dış çap',
      kind: 'NUMERIC' as const,
      unit: 'mm',
      lowerLimit: 19.98,
      upperLimit: 20.02,
      sampleSize: 5,
    }
    expect(judge(diameter, text)).toBe('fails')
    expect(formatExcess(20.031, diameter)).toBe('Sınırı 0,011\u00a0mm aşıyor')
    expect(formatLimits(diameter)).toContain('20,02 mm')
  })

  it('dates are written as usual', () => expect(formatDate('2026-12-31')).toBe('31.12.2026'))

  it('the first page counts the records it does not name', () =>
    expect(firstOf(['a', 'b', 'c', 'd'], 60)).toBe('a, b ve 58 kayıt daha'))

  it('the history is Turkish, except for what people wrote', () => {
    expect(details({ disposition: 'USE_AS_IS', reason: 'OK, now 5.5' })).toBe(
      'Karar: Olduğu gibi kullanım\nGerekçe: OK, now 5.5',
    )
    expect(details({ values: 'Dış çap (1: 20.005, 2: 19.991); Çizik yok (1: OK, 2: not OK)' })).toBe(
      'Değerler: Dış çap (1: 20,005; 2: 19,991); Çizik yok (1: uygun; 2: uygun değil)',
    )
    expect(details({ changes: 'Dış çap, sample 2: 20.005, now 20.031; Çizik yok, sample 1: OK, now removed' })).toBe(
      'Değişiklikler: Dış çap, 2. numune: 20,005 → 20,031; Çizik yok, 1. numune: uygun → silindi',
    )
  })

  it('a sentence that nobody has translated stays readable', () =>
    expect(fromServer('Something new happened.')).toBe('Something new happened.'))
})

/** The sentences for people in the source of the server, with 7 in the place of a number or a name. */
function sentencesOfTheServer() {
  const main = '../backend/src/main'
  const java = readdirSync(`${main}/java`, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.java$/.test(file))
    .map((file) => readFileSync(join(main, 'java', file), 'utf8'))
    .join('\n')
  const literals = [...java.matchAll(/"((?:[A-Z]|%[ds] )[^"\n]*\.)"/g)].map((m) => m[1] ?? '')
  const missing = [...java.matchAll(/notFound\("([^"]+)"\)/g)].map((m) => `${m[1]} does not exist.`)
  const fields = readFileSync(`${main}/resources/ValidationMessages.properties`, 'utf8')
    .split('\n')
    .filter((line) => line.startsWith('jakarta'))
    .map((line) => line.slice(line.indexOf('=') + 1))
  return [...new Set([...literals, ...missing, ...fields])].map((text) => text.replace(/%[ds]|\{\w+\}/g, '7'))
}

it('every sentence of the server has a Turkish one', () => {
  setLanguage('tr')
  const sentences = sentencesOfTheServer()
  expect(sentences.length).toBeGreaterThan(80)
  expect(sentences.filter((text) => fromServer(text) === text)).toEqual([])
  expect(fromServer('The lot has only 240 parts.')).toContain('240')
  expect(fromServer('Dış çap needs a number.')).toContain('Dış çap')
})

/** Every text of a dictionary that needs no value from the page. */
const texts = (words: object): string[] =>
  Object.values(words).flatMap((value: unknown) =>
    typeof value === 'string' ? [value] : typeof value === 'object' && value !== null ? texts(value) : [],
  )

it('no English text was left in the Turkish dictionary', () => {
  const english = new Set(texts(en))
  // "Plan" is the same word in both.
  expect(texts(tr).filter((text) => english.has(text))).toEqual(['Plan'])
})
