import type { Role, Schemas } from './api/client'

export const roles: Record<Role, string> = {
  OPERATOR: 'Operator',
  ENGINEER: 'Quality engineer',
  MANAGER: 'Quality manager',
  ADMIN: 'Administrator',
}

export type LotStatus = Schemas['LotView']['status']
export const lotStatuses: Record<LotStatus, string> = {
  PENDING: 'Pending',
  ON_HOLD: 'On hold',
  RELEASED: 'Released',
  REJECTED: 'Rejected',
}

export type NonconformityStatus = Schemas['NonconformityView']['status']
export const nonconformityStatuses: Record<NonconformityStatus, string> = {
  OPEN: 'Decision needed',
  AWAITING_APPROVAL: 'Awaiting approval',
  IN_PROGRESS: 'Being carried out',
  CLOSED: 'Closed',
  CANCELLED: 'Cancelled',
}

export type Severity = Schemas['NonconformityReport']['severity']
export const severities: Record<Severity, string> = { MINOR: 'Minor', MAJOR: 'Major', CRITICAL: 'Critical' }

export type Disposition = Schemas['Decide']['disposition']
export const dispositions: Record<Disposition, string> = {
  REWORK: 'Rework',
  SCRAP: 'Scrap',
  RETURN: 'Return to supplier',
  USE_AS_IS: 'Use as is',
}

export type ActionStatus = Schemas['ActionView']['status']
export const actionStatuses: Record<ActionStatus, string> = {
  ANALYSIS: 'Finding the cause',
  IN_PROGRESS: 'Tasks under way',
  VERIFICATION: 'To be verified',
  CLOSED: 'Closed',
}

export type PlanStatus = Schemas['PlanView']['status']
export const planStatuses: Record<PlanStatus, string> = { DRAFT: 'Draft', RELEASED: 'Released', RETIRED: 'Retired' }

export const inspectionStates = {
  IN_PROGRESS: 'In progress',
  CANCELLED: 'Cancelled',
  ACCEPTED: 'Accepted',
  REJECTED: 'Rejected',
} as const

export const auditActions: Record<string, string> = {
  'session.started': 'Signed in',
  'session.refused': 'Sign-in refused',
  'user.created': 'Account created',
  'user.updated': 'Account changed',
  'user.password-reset': 'Password reset',
  'user.password-changed': 'Password changed',
  'product.created': 'Product created',
  'product.updated': 'Product changed',
  'defect-type.created': 'Defect type created',
  'defect-type.updated': 'Defect type changed',
  'plan.created': 'Plan revision created',
  'plan.updated': 'Plan draft changed',
  'plan.released': 'Plan released',
  'lot.created': 'Lot created',
  'lot.held': 'Lot put on hold',
  'lot.released': 'Lot released',
  'lot.rejected': 'Lot rejected',
  'inspection.started': 'Inspection started',
  'inspection.measured': 'Values recorded',
  'inspection.corrected': 'Measurements corrected',
  'inspection.completed': 'Inspection completed',
  'inspection.cancelled': 'Inspection cancelled',
  'nonconformity.reported': 'Nonconformity reported',
  'nonconformity.decided': 'Decision made',
  'nonconformity.approved': 'Decision approved',
  'nonconformity.refused': 'Decision not approved',
  'nonconformity.closed': 'Nonconformity closed',
  'nonconformity.cancelled': 'Nonconformity cancelled',
  'nonconformity.linked': 'Linked to a corrective action',
  'nonconformity.unlinked': 'Link to the corrective action removed',
  'action.opened': 'Corrective action opened',
  'action.root-cause-set': 'Cause recorded',
  'action.task-added': 'Task added',
  'action.task-completed': 'Task completed',
  'action.not-effective': 'Found not effective',
  'action.closed': 'Verified and closed',
}

export const ncNumber = (number: number) => `NC-${String(number).padStart(5, '0')}`
export const caNumber = (number: number) => `CA-${String(number).padStart(5, '0')}`
