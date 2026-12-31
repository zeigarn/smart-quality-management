import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, data } from '../api/client'
import { formatTime } from '../format'
import { ncNumber, nonconformityStatuses, severities, type NonconformityStatus, type Severity } from '../labels'
import { Input, options, Select } from '../ui/form'
import { DataTable, FilterBar, Loaded, NoMatch, PageTitle, Pages, Panel, TextLink, useFilters } from '../ui/layout'
import { NonconformityTag, SeverityText } from '../ui/tag'
import { useDefectTypes } from './queries'

export function NonconformitiesPage() {
  const filters = useFilters()
  const types = useDefectTypes()
  const query = {
    q: filters.get('q'),
    status: (filters.get('status') || undefined) as NonconformityStatus | undefined,
    severity: (filters.get('severity') || undefined) as Severity | undefined,
    defectTypeId: filters.get('defect') || undefined,
    page: filters.page,
  }
  const list = useQuery({
    queryKey: ['nonconformities', query],
    queryFn: () => data(api.GET('/api/nonconformities', { params: { query } })),
    placeholderData: keepPreviousData,
  })
  return (
    <>
      <PageTitle title="Nonconformities" />
      <FilterBar>
        <Input
          label="Search"
          name="q"
          type="search"
          placeholder="Number, lot, product or text"
          value={query.q}
          onChange={(e) => filters.set('q', e.target.value)}
        />
        <Select
          label="Status"
          name="status"
          value={filters.get('status')}
          onChange={(e) => filters.set('status', e.target.value)}
        >
          <option value="">All</option>
          {options(nonconformityStatuses)}
        </Select>
        <Select
          label="Severity"
          name="severity"
          value={filters.get('severity')}
          onChange={(e) => filters.set('severity', e.target.value)}
        >
          <option value="">All</option>
          {options(severities)}
        </Select>
        <Select
          label="Defect type"
          name="defect"
          value={filters.get('defect')}
          onChange={(e) => filters.set('defect', e.target.value)}
        >
          <option value="">All</option>
          {types.data?.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </Select>
      </FilterBar>
      <Panel>
        <Loaded query={list}>
          {(page) => (
            <>
              {page.items.length === 0 ? (
                <NoMatch filters={filters}>No nonconformities yet. Defects are reported on the page of a lot.</NoMatch>
              ) : (
                <DataTable
                  caption="Nonconformities"
                  rows={page.items}
                  rowKey={(n) => n.id}
                  columns={[
                    {
                      name: 'Number',
                      oneLine: true,
                      cell: (n) => <TextLink to={`/nonconformities/${n.id}`}>{ncNumber(n.number)}</TextLink>,
                    },
                    {
                      name: 'Lot',
                      oneLine: true,
                      cell: (n) => <TextLink to={`/lots/${n.lotId}`}>{n.lotNumber}</TextLink>,
                    },
                    { name: 'Product', cell: (n) => n.productName },
                    { name: 'Defect', cell: (n) => n.defectTypeName },
                    { name: 'Severity', cell: (n) => <SeverityText severity={n.severity} /> },
                    { name: 'Reported', oneLine: true, cell: (n) => formatTime(n.reportedAt) },
                    { name: 'Status', cell: (n) => <NonconformityTag status={n.status} /> },
                  ]}
                />
              )}
              <Pages {...page} onChange={(n) => filters.set('page', n ? String(n) : '')} />
            </>
          )}
        </Loaded>
      </Panel>
    </>
  )
}
