/**
 * Measurements that are typed but not saved. They survive a wrong click, a reload and the end of the session. They
 * stay in this browser tab, and only the person who typed them gets them back.
 *
 * Each one is kept with the value it replaces. When someone else saves in the meantime, this tells whether both have
 * changed the same field (a three-way merge).
 */
import { decimalsIn, parseNumber } from '../format'

/** What stands in the fields, by characteristic and sample. "yes" and "no" for the checks without a number. */
export type Entries = Record<string, string>

export interface Change {
  /** The version of the inspection that the value was typed on. */
  version: number
  /** The saved value of that version. Empty if there was none. */
  base: string
  mine: string
}
export type Draft = Record<string, Change>

/** "20,0" and "20" are the same value, so nobody has to choose between them. */
function meaning(text: string | undefined) {
  const clean = (text ?? '').trim()
  const number = parseNumber(clean)
  return number === null ? clean : String(number)
}

export const same = (a: string | undefined, b: string | undefined) => meaning(a) === meaning(b)

/** The same value, and measured equally exactly: "20,0" and "20.0", but not "20". */
export const identical = (a: string | undefined, b: string | undefined) =>
  same(a, b) && decimalsIn(a ?? '') === decimalsIn(b ?? '')

/** The fields that differ from the saved values. A field that was emptied counts too. */
export function changes(version: number, saved: Entries, entries: Entries): Draft {
  const places = new Set([...Object.keys(saved), ...Object.keys(entries)])
  return Object.fromEntries(
    [...places]
      .filter((place) => !identical(saved[place], entries[place]))
      .map((place) => [place, { version, base: saved[place] ?? '', mine: entries[place] ?? '' }]),
  )
}

/**
 * Puts a draft on top of newer saved values. If only one side has changed a field, that side counts. If both have, and
 * not to the same value, the saved value stays in the field and the person has to choose.
 */
export function merge(version: number, saved: Entries, draft: Draft): { entries: Entries; conflicts: Draft } {
  const entries = { ...saved }
  const conflicts: Draft = {}
  for (const [place, change] of Object.entries(draft)) {
    if (change.version === version || same(saved[place], change.base)) entries[place] = change.mine
    else if (!same(saved[place], change.mine)) conflicts[place] = change
  }
  return { entries, conflicts }
}

const key = (inspectionId: string, personId: string) => `measurements ${inspectionId} ${personId}`

const isChange = (value: unknown): value is Change =>
  typeof value === 'object' &&
  value !== null &&
  'version' in value &&
  typeof value.version === 'number' &&
  'base' in value &&
  typeof value.base === 'string' &&
  'mine' in value &&
  typeof value.mine === 'string'

export function readDraft(inspectionId: string, personId: string): Draft {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(key(inspectionId, personId)) ?? '{}')
    if (typeof stored !== 'object' || stored === null) return {}
    const draft: Draft = {}
    for (const [place, value] of Object.entries(stored)) {
      if (isChange(value)) draft[place] = value
      // Version 1.0.0 kept only the typed value. So any other saved value needs a decision.
      else if (typeof value === 'string') draft[place] = { version: -1, base: '', mine: value }
    }
    return draft
  } catch {
    return {}
  }
}

export function writeDraft(inspectionId: string, personId: string, draft: Draft) {
  try {
    if (Object.keys(draft).length === 0) sessionStorage.removeItem(key(inspectionId, personId))
    else sessionStorage.setItem(key(inspectionId, personId), JSON.stringify(draft))
  } catch {
    // Without storage the page still works. Only the draft is missing.
  }
}
