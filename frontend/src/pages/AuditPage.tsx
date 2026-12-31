import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, data } from '../api/client'
import { formatTime } from '../format'
import { auditActions } from '../labels'
import { details } from '../ui/History'
import { DataTable, Loaded, PageTitle, Pages, Panel, useFilters } from '../ui/layout'

export function AuditPage() {
  const filters = useFilters()
  const events = useQuery({
    queryKey: ['audit', 'all', filters.page],
    queryFn: () => data(api.GET('/api/audit-events', { params: { query: { page: filters.page } } })),
    placeholderData: keepPreviousData,
  })
  return (
    <>
      <PageTitle title="Audit log" />
      <p className="mb-4 max-w-prose text-muted">
        Everything that was changed or decided, by whom and when. Entries cannot be changed or deleted.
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
