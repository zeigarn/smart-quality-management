import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, data } from '../api/client'
import { formatTime } from '../format'
import { auditActions } from '../labels'
import { useCan } from '../session'
import { details } from '../ui/History'
import { DataTable, Loaded, PageTitle, Pages, Panel, TextLink, useFilters } from '../ui/layout'

/** Where a record can be looked at. Defect types and accounts have no page of their own. */
const records: Record<string, [path: string, name: string]> = {
  product: ['/products', 'Product'],
  lot: ['/lots', 'Lot'],
  inspection: ['/inspections', 'Inspection'],
  nonconformity: ['/nonconformities', 'Nonconformity'],
  'corrective-action': ['/corrective-actions', 'Corrective action'],
}

export function AuditPage() {
  const can = useCan()
  const filters = useFilters()
  const events = useQuery({
    queryKey: ['audit', 'all', filters.page],
    queryFn: () => data(api.GET('/api/audit-events', { params: { query: { page: filters.page } } })),
    placeholderData: keepPreviousData,
  })
  return (
    <>
      <PageTitle title="Audit log" />
      <p className="-mt-4 mb-7 max-w-prose text-muted">
        What was changed or decided, by whom and when. Nobody can change or delete an entry with this application.
      </p>
      <Panel>
        <Loaded query={events}>
          {(page) => (
            <>
              <DataTable
                caption="Audit log"
                rows={page.items}
                rowKey={(e) => String(e.id)}
                columns={[
                  { name: 'What', cell: (e) => auditActions[e.action] ?? e.action },
                  {
                    name: 'Record',
                    cell: (e) => {
                      const [path, name] = records[e.entityType] ?? []
                      return path && name && can.workOnQuality ? (
                        <TextLink to={`${path}/${e.entityId}`}>
                          {typeof e.details.lotNumber === 'string' && e.entityType === 'lot'
                            ? `${name} ${e.details.lotNumber}`
                            : name}
                        </TextLink>
                      ) : null
                    },
                  },
                  { name: 'Who', cell: (e) => <span className="whitespace-nowrap">{e.actorName}</span> },
                  { name: 'When', cell: (e) => <span className="whitespace-nowrap">{formatTime(e.occurredAt)}</span> },
                  {
                    name: 'Details',
                    cell: (e) => {
                      const text = details(e.details)
                      return text && <span className="break-words whitespace-pre-line">{text}</span>
                    },
                  },
                ]}
              />
              <Pages {...page} onChange={(n) => filters.set('page', n ? String(n) : '')} />
            </>
          )}
        </Loaded>
      </Panel>
    </>
  )
}
