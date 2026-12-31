import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, data } from '../api/client'
import { formatTime } from '../format'
import { t } from '../language'
import { useCan } from '../session'
import { actionName, details } from '../ui/History'
import { DataTable, Loaded, PageTitle, Pages, Panel, TextLink, useFilters } from '../ui/layout'

/** Where a record can be looked at. Defect types and accounts have no page of their own. */
const paths = {
  product: '/products',
  lot: '/lots',
  inspection: '/inspections',
  nonconformity: '/nonconformities',
  'corrective-action': '/corrective-actions',
}
const hasPath = (type: string): type is keyof typeof paths => Object.hasOwn(paths, type)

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
      <PageTitle title={t.app.audit} />
      <p className="-mt-4 mb-7 max-w-prose text-muted">{t.audit.text}</p>
      <Panel>
        <Loaded query={events}>
          {(page) => (
            <>
              <DataTable
                caption={t.app.audit}
                rows={page.items}
                rowKey={(e) => String(e.id)}
                columns={[
                  { name: t.audit.what, cell: (e) => actionName(e.action) },
                  {
                    name: t.audit.record,
                    oneLine: true,
                    cell: (e) => {
                      if (!hasPath(e.entityType) || !can.workOnQuality) return null
                      return (
                        <TextLink to={`${paths[e.entityType]}/${e.entityId}`}>
                          {typeof e.details.lotNumber === 'string' && e.entityType === 'lot'
                            ? t.common.lotNamed(e.details.lotNumber)
                            : t.audit.records[e.entityType]}
                        </TextLink>
                      )
                    },
                  },
                  { name: t.audit.who, cell: (e) => <span className="whitespace-nowrap">{e.actorName}</span> },
                  {
                    name: t.audit.when,
                    cell: (e) => <span className="whitespace-nowrap">{formatTime(e.occurredAt)}</span>,
                  },
                  {
                    name: t.audit.details,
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
