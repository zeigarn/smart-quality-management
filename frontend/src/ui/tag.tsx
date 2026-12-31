import type { ReactNode } from 'react'
import {
  actionStatuses,
  inspectionStates,
  lotStatuses,
  nonconformityStatuses,
  planStatuses,
  severities,
  type ActionStatus,
  type LotStatus,
  type NonconformityStatus,
  type PlanStatus,
  type Severity,
} from '../labels'

export type Tone = 'plain' | 'wait' | 'go' | 'stop' | 'ended'

/** A sign in ink, or in colour where somebody has to act. */
export const tones: Record<Tone, string> = {
  plain: 'text-ink',
  wait: 'text-hold',
  go: 'text-go',
  stop: 'text-stop',
  ended: 'text-muted',
}

/** Every tone has its own shape, so nobody needs the colour. */
const shapes: Record<Tone, ReactNode> = {
  plain: <circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="2.5" />,
  wait: <path d="M3 2h3.6v12H3zM9.4 2H13v12H9.4z" />,
  go: <path d="m1.4 8.6 2-2 3.1 3.1 6.1-6.9 2.1 1.9-8.1 9.2z" />,
  stop: <path d="M8 1.2 15.5 14.6H.5z" />,
  ended: <path d="M2 6.7h12v2.6H2z" />,
}

export const Shape = ({ tone, className = 'size-3.5' }: { tone: Tone; className?: string }) => (
  <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor" className={`shrink-0 ${className}`}>
    {shapes[tone]}
  </svg>
)

/** The words carry the meaning, the sign repeats it. */
function Tag({ tone, large, children }: { tone: Tone; large?: boolean; children: string }) {
  return (
    <span
      className={`inline-flex items-center font-semibold whitespace-nowrap ${tones[tone]} ${
        large ? 'min-h-11 gap-2.5 text-xl' : 'gap-2'
      }`}
    >
      <Shape tone={tone} className={large ? 'size-5' : undefined} />
      {children}
    </span>
  )
}

const lotTones: Record<LotStatus, Tone> = { PENDING: 'plain', ON_HOLD: 'wait', RELEASED: 'go', REJECTED: 'stop' }
export const LotTag = ({ status, large }: { status: LotStatus; large?: boolean }) => (
  <Tag tone={lotTones[status]} large={large}>
    {lotStatuses[status]}
  </Tag>
)

const ncTones: Record<NonconformityStatus, Tone> = {
  OPEN: 'stop',
  AWAITING_APPROVAL: 'wait',
  IN_PROGRESS: 'plain',
  CLOSED: 'ended',
  CANCELLED: 'ended',
}
export const NonconformityTag = ({ status, large }: { status: NonconformityStatus; large?: boolean }) => (
  <Tag tone={ncTones[status]} large={large}>
    {nonconformityStatuses[status]}
  </Tag>
)

const actionTones: Record<ActionStatus, Tone> = {
  ANALYSIS: 'stop',
  IN_PROGRESS: 'plain',
  VERIFICATION: 'wait',
  CLOSED: 'ended',
}
export const ActionTag = ({ status, large }: { status: ActionStatus; large?: boolean }) => (
  <Tag tone={actionTones[status]} large={large}>
    {actionStatuses[status]}
  </Tag>
)

const planTones: Record<PlanStatus, Tone> = { DRAFT: 'wait', RELEASED: 'go', RETIRED: 'ended' }
export const PlanTag = ({ status }: { status: PlanStatus }) => (
  <Tag tone={planTones[status]}>{planStatuses[status]}</Tag>
)

export function InspectionTag({
  status,
  result,
  large,
}: {
  status: 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'
  result: 'ACCEPTED' | 'REJECTED' | null
  large?: boolean
}) {
  const state = status === 'COMPLETED' && result ? result : status === 'CANCELLED' ? 'CANCELLED' : 'IN_PROGRESS'
  const tone = { IN_PROGRESS: 'plain', CANCELLED: 'ended', ACCEPTED: 'go', REJECTED: 'stop' } as const
  return (
    <Tag tone={tone[state]} large={large}>
      {inspectionStates[state]}
    </Tag>
  )
}

export function SeverityText({ severity }: { severity: Severity }) {
  return <span className={severity === 'CRITICAL' ? 'font-semibold text-stop' : ''}>{severities[severity]}</span>
}
