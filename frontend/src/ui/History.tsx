import { useQuery } from '@tanstack/react-query'
import { api, data } from '../api/client'
import { formatTime } from '../format'
import { auditActions, dispositions, severities } from '../labels'
import { useCan } from '../session'
import { Loaded, Panel } from './layout'

const words: Record<string, string> = { ...dispositions, ...severities, ACCEPTED: 'Accepted', REJECTED: 'Rejected' }

const sentenceCase = (text: string) => text.replace(/^./, (first) => first.toUpperCase())

/** What people wrote or decided. Identifiers are left out, because they tell a reader nothing. */
export function details(values: Record<string, unknown>) {
  return Object.entries(values)
    .filter(([name, value]) => !name.endsWith('Id') && typeof value !== 'object')
    .map(
      ([name, value]) =>
        `${sentenceCase(name.replace(/([A-Z])/g, ' $1').toLowerCase())}: ${words[String(value)] ?? String(value)}`,
    )
    .join('\n')
}

/** The audit log of one record, for those who may read it. */
export function History({ entityId }: { entityId: string }) {
  const can = useCan()
  const events = useQuery({
    queryKey: ['audit', entityId],
    queryFn: () => data(api.GET('/api/audit-events', { params: { query: { entityId } } })),
    enabled: can.readAudit,
  })
  if (!can.readAudit) return null
  return (
    <Panel title="History">
      <Loaded query={events}>
        {(page) => (
          <ol className="divide-y divide-line">
            {page.items.map((event) => (
              <li key={event.id} className="py-2">
                <p>
                  <span className="font-medium">{auditActions[event.action] ?? event.action}</span> by {event.actorName}
                </p>
                <p className="text-sm break-words whitespace-pre-line text-muted">
                  {[formatTime(event.occurredAt), details(event.details)].filter(Boolean).join('\n')}
                </p>
              </li>
            ))}
          </ol>
        )}
      </Loaded>
    </Panel>
  )
}
