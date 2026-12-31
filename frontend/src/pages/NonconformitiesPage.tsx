import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, data } from '../api/client'
import { formatTime } from '../format'
import { ncNumber, type NonconformityStatus, type Severity } from '../labels'
import { t } from '../language'
import { options, Select } from '../ui/form'
import {
  DataTable,
  FilterBar,
  Loaded,
  NoMatch,
  PageTitle,
  Pages,
  Panel,
  Search,
  StatusFilter,
  TextLink,
  useFilters,
} from '../ui/layout'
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
      <PageTitle title={t.app.nonconformities} />
      <FilterBar>
        <Search filters={filters} placeholder={t.nonconformities.search} />
        <Select
          label={t.common.severity}
          name="severity"
          value={filters.get('severity')}
          onChange={(e) => filters.set('severity', e.target.value)}
        >
          <option value="">{t.common.all}</option>
          {options(t.severities)}
        </Select>
        <Select
          label={t.common.defectType}
          name="defect"
          value={filters.get('defect')}
          onChange={(e) => filters.set('defect', e.target.value)}
        >
          <option value="">{t.common.all}</option>
          {types.data?.map((type) => (
            <option key={type.id} value={type.id}>
              {type.name}
            </option>
          ))}
        </Select>
        <StatusFilter filters={filters} labels={t.nonconformityStatuses} />
      </FilterBar>
      <Panel>
        <Loaded query={list}>
          {(page) => (
            <>
              {page.items.length === 0 ? (
                <NoMatch filters={filters}>{t.nonconformities.none}</NoMatch>
              ) : (
                <DataTable
                  caption={t.app.nonconformities}
                  rows={page.items}
                  rowKey={(n) => n.id}
                  columns={[
                    {
                      name: t.common.number,
                      oneLine: true,
                      cell: (n) => (
                        <TextLink row to={`/nonconformities/${n.id}`}>
                          {ncNumber(n.number)}
                        </TextLink>
                      ),
                    },
                    {
                      name: t.common.lot,
                      oneLine: true,
                      cell: (n) => <TextLink to={`/lots/${n.lotId}`}>{n.lotNumber}</TextLink>,
                    },
                    { name: t.common.product, cell: (n) => n.productName },
                    { name: t.common.defect, cell: (n) => n.defectTypeName },
                    { name: t.common.severity, cell: (n) => <SeverityText severity={n.severity} /> },
                    { name: t.nonconformities.reported, oneLine: true, cell: (n) => formatTime(n.reportedAt) },
                    { name: t.common.status, cell: (n) => <NonconformityTag status={n.status} /> },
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
