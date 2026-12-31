import { useQuery } from '@tanstack/react-query'
import { api, everything } from '../api/client'
import { formatDate, formatTime } from '../format'
import { t } from '../language'
import { useCan } from '../session'
import { Loaded, Panel } from './layout'

const words = (): Record<string, string> => ({
  ...t.dispositions,
  ...t.severities,
  ...t.roles,
  ACCEPTED: t.inspectionStates.ACCEPTED,
  REJECTED: t.inspectionStates.REJECTED,
  true: t.common.yes,
  false: t.common.no,
})

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
/** The names are in the dictionary. A new one of the server is still readable without an entry. */
const label = (name: string) =>
  (t.auditDetails as Record<string, string>)[name] ??
  name
    .replace(/([A-Z])/g, ' $1')
    .toLowerCase()
    .replace(/^./, (first) => first.toUpperCase())
function word(value: unknown) {
  const text = String(value)
  return words()[text] ?? (/^\d{4}-\d\d-\d\d$/.test(text) ? formatDate(text) : text)
}

/** Only what the server wrote itself is put into other words, never what a person wrote. */
const detail = (name: string, value: unknown) =>
  name === 'values' || name === 'changes' ? t.history.values(String(value)) : word(value)

export const actionName = (action: string) => (t.auditActions as Record<string, string>)[action] ?? action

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
    .map(([name, value]) => `${label(name)}: ${detail(name, value)}`)
  if (isRecord(before) && isRecord(after)) {
    for (const [name, value] of Object.entries(after)) {
      if (value !== before[name]) lines.push(`${label(name)}: ${t.history.changed(word(before[name]), word(value))}`)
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
    <Panel title={t.history.title} plain>
      <Loaded query={events}>
        {(items) => (
          <ol className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-5 border-l-2 border-ink pl-5">
            {items.map((event) => (
              <li key={event.id} className="relative">
                <span aria-hidden="true" className="absolute top-3 -left-5 h-0.5 w-3 bg-ink" />
                <p className="break-words">
                  {t.history.entry(<span className="font-semibold">{actionName(event.action)}</span>, event.actorName)}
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
