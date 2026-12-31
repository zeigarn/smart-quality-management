/**
 * Measurements that are typed but not saved. They survive a wrong click, a reload and the end of the session. They
 * stay in this browser tab, and only the person who typed them gets them back.
 */
import { parseNumber } from '../format'

/** What stands in the fields, by characteristic and sample. "yes" and "no" for the checks without a number. */
export type Entries = Record<string, string>

/** "20,0" and "20" are the same value. */
function meaning(text: string | undefined) {
  const clean = (text ?? '').trim()
  const number = parseNumber(clean)
  return number === null ? clean : String(number)
}

/** The fields that differ from the saved values. A field that was emptied counts too. */
export function changes(saved: Entries, entries: Entries): Entries {
  const places = new Set([...Object.keys(saved), ...Object.keys(entries)])
  return Object.fromEntries(
    [...places]
      .filter((place) => meaning(saved[place]) !== meaning(entries[place]))
      .map((place) => [place, entries[place] ?? '']),
  )
}

const key = (inspectionId: string, personId: string) => `measurements ${inspectionId} ${personId}`

export function readDraft(inspectionId: string, personId: string): Entries {
  try {
    const draft: unknown = JSON.parse(sessionStorage.getItem(key(inspectionId, personId)) ?? '{}')
    return typeof draft === 'object' && draft !== null ? (draft as Entries) : {}
  } catch {
    return {}
  }
}

export function writeDraft(inspectionId: string, personId: string, draft: Entries) {
  try {
    if (Object.keys(draft).length === 0) sessionStorage.removeItem(key(inspectionId, personId))
    else sessionStorage.setItem(key(inspectionId, personId), JSON.stringify(draft))
  } catch {
    // Without storage the page still works. Only the draft is missing.
  }
}
