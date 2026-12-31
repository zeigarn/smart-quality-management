import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { api, data } from '../api/client'
import { formatDate } from '../format'
import type { LotStatus } from '../labels'
import { t } from '../language'
import { buttonClass, Select } from '../ui/form'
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
import { LotTag } from '../ui/tag'
import { useProducts } from './queries'

export function LotsPage() {
  const filters = useFilters()
  const products = useProducts()
  const query = {
    q: filters.get('q'),
    status: (filters.get('status') || undefined) as LotStatus | undefined,
    productId: filters.get('product') || undefined,
    page: filters.page,
  }
  const lots = useQuery({
    queryKey: ['lots', query],
    queryFn: () => data(api.GET('/api/lots', { params: { query } })),
    placeholderData: keepPreviousData,
  })
  return (
    <>
      <PageTitle title={t.app.lots}>
        <Link to="/lots/new" className={buttonClass()}>
          {t.home.newLot}
        </Link>
      </PageTitle>
      <FilterBar>
        <Search filters={filters} placeholder={t.lots.search} />
        <Select
          label={t.common.product}
          name="product"
          value={filters.get('product')}
          onChange={(e) => filters.set('product', e.target.value)}
        >
          <option value="">{t.common.all}</option>
          {products.data?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code} {p.name}
            </option>
          ))}
        </Select>
        <StatusFilter filters={filters} labels={t.lotStatuses} />
      </FilterBar>
      <Panel>
        <Loaded query={lots}>
          {(page) => (
            <>
              {page.items.length === 0 ? (
                <NoMatch filters={filters}>{t.lots.none}</NoMatch>
              ) : (
                <DataTable
                  caption={t.app.lots}
                  rows={page.items}
                  rowKey={(lot) => lot.id}
                  columns={[
                    {
                      name: t.common.lot,
                      oneLine: true,
                      cell: (lot) => (
                        <TextLink row to={`/lots/${lot.id}`}>
                          {lot.lotNumber}
                        </TextLink>
                      ),
                    },
                    { name: t.common.product, cell: (lot) => `${lot.productCode} ${lot.productName}` },
                    { name: t.common.produced, oneLine: true, cell: (lot) => formatDate(lot.producedOn) },
                    { name: t.common.quantity, number: true, cell: (lot) => lot.quantity },
                    { name: t.common.status, cell: (lot) => <LotTag status={lot.status} /> },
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
