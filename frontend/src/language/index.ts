import { useSyncExternalStore } from 'react'
import { en, type Words } from './en'
import { serverInTurkish } from './server'
import { tr } from './tr'

/** Every language by its own name, as someone who reads only that one looks for it. */
export const languages = { en: 'English', tr: 'Türkçe' } as const
export type Language = keyof typeof languages

const words: Record<Language, Words> = { en, tr }
const KEY = 'language'

const isLanguage = (value: string | undefined | null): value is Language => value === 'en' || value === 'tr'

/** What this person chose here before, else the first language of the browser that there is, else English. */
export function preferred(stored: string | null, browser: readonly string[]): Language {
  if (isLanguage(stored)) return stored
  return browser.map((tag) => tag.toLowerCase().split('-')[0]).find(isLanguage) ?? 'en'
}

function stored() {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

/**
 * The language and its words. Importing modules always see the current ones. So a function that only writes a number or
 * a limit needs no hook. The page itself is drawn again from the top, see `useLanguage` in App.tsx.
 */
export let language: Language = preferred(stored(), navigator.languages)
export let t: Words = words[language]
document.documentElement.lang = language

const listeners = new Set<() => void>()

export function setLanguage(next: Language) {
  language = next
  t = words[next]
  document.documentElement.lang = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // Without storage the choice lasts until the page is closed.
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useLanguage = () => useSyncExternalStore(subscribe, () => language)

/** A sentence of the server in the language of the page. */
export const fromServer = (text: string) => (language === 'tr' ? serverInTurkish(text) : text)
