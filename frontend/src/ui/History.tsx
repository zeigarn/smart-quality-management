import { useQuery } from '@tanstack/react-query'
import { api, everything } from '../api/client'
import { formatTime } from '../format'
import { auditActions, dispositions, roles, severities } from '../labels'
import { useCan } from '../session'
import { Loaded, Panel } from './layout'

const words: Record<string, string> = {
  ...dispositions,
  ...severities,
  ...roles,
  ACCEPTED: 'Accepted',
  REJECTED: 'Rejected',
  true: 'Yes',
  false: 'No',
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const label = (name: string) =>
  name
    .replace(/([A-Z])/g, ' $1')
    .toLowerCase()
    .replace(/^./, (first) => first.toUpperCase())
const word = (value: unknown) => words[String(value)] ?? String(value)

/**
 * What people wrote or decided. Identifiers are left out, because they tell a reader nothing. Of a changed record only
 * the differences are shown.
 *
 * @param shown texts that the page already shows, so the history does not repeat them
 */
export function details(values: Record<string, unknown>, shown: (string | null)[] = []) {
  const { before, after, ...rest } = values
  const lines = Object.entries(rest)
    .filter(
      ([name, value]) => !name.endsWith('Id') && typeof value !== 'object' && !shown.some((text) => text === value),
    )
    .map(([name, value]) => `${label(name)}: ${word(value)}`)
  if (isRecord(before) && isRecord(after)) {
    for (const [name, value] of Object.entries(after)) {
      if (value !== before[name]) lines.push(`${label(name)}: ${word(before[name])}, now ${word(value)}`)
    }
  }
  return lines.join('\n')
}

/** The audit log of one record, for those who may read it. */
export function History({ entityId, shown }: { entityId: string; shown?: (string | null)[] }) {
  const can = useCan()
  const events = useQuery({
    queryKey: ['audit', entityId],
    queryFn: () => everything((page) => api.GET('/api/audit-events', { params: { query: { entityId, page } } })),
    enabled: can.readAudit,
  })
  if (!can.readAudit) return null
  return (
    <Panel title="History" plain>
      <Loaded query={events}>
        {(items) => (
          <ol className="grid gap-5 border-l border-line pl-5">
            {items.map((event) => (
              <li key={event.id} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 -left-5 size-2 -translate-x-1/2 rounded-full bg-field ring-4 ring-ground"
                />
                <p>
                  <span className="font-semibold">{auditActions[event.action] ?? event.action}</span> by{' '}
                  {event.actorName}
                </p>
                <p className="text-sm break-words whitespace-pre-line text-muted">
                  {[formatTime(event.occurredAt), details(event.details, shown)].filter(Boolean).join('\n')}
                </p>
              </li>
            ))}
          </ol>
        )}
      </Loaded>
    </Panel>
  )
}
