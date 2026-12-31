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

type Tone = 'plain' | 'wait' | 'go' | 'stop' | 'ended'

const tones: Record<Tone, string> = {
  plain: 'bg-wash text-accent-strong',
  wait: 'bg-hold-wash text-hold',
  go: 'bg-go-wash text-go',
  stop: 'bg-stop-wash text-stop',
  ended: 'bg-ground text-muted',
}

/** Cut like the tag on a part, with a hole at one end. The words carry the meaning, the colour repeats it. */
function Tag({ tone, large, children }: { tone: Tone; large?: boolean; children: string }) {
  return (
    <span
      className={`inline-flex items-center font-semibold whitespace-nowrap ${tones[tone]} ${
        large
          ? 'gap-2 rounded-l-[1.25rem] rounded-r-lg py-2 pr-4 pl-3 text-base'
          : 'gap-1.5 rounded-l-xl rounded-r-md py-0.5 pr-2.5 pl-2 text-sm'
      }`}
    >
      <span
        aria-hidden="true"
        className={`rounded-full bg-paper ring-1 ring-current ${large ? 'size-2.5' : 'size-1.5'}`}
      />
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
