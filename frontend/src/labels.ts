import type { Schemas } from './api/client'

/** The states of the records. Their names are in the dictionaries, see language/en.tsx. */
export type LotStatus = Schemas['LotView']['status']
export type NonconformityStatus = Schemas['NonconformityView']['status']
export type Severity = Schemas['NonconformityReport']['severity']
export type Disposition = Schemas['Decide']['disposition']
export type ActionStatus = Schemas['ActionView']['status']
export type PlanStatus = Schemas['PlanView']['status']

export const ncNumber = (number: number) => `NC-${String(number).padStart(5, '0')}`
export const caNumber = (number: number) => `CA-${String(number).padStart(5, '0')}`
