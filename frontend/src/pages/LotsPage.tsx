import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { api, data } from '../api/client'
import { formatDate } from '../format'
import { lotStatuses, type LotStatus } from '../labels'
import { buttonClass, Input, options, Select } from '../ui/form'
import { DataTable, FilterBar, Loaded, NoMatch, PageTitle, Pages, Panel, TextLink, useFilters } from '../ui/layout'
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
      <PageTitle title="Lots">
        <Link to="/lots/new" className={buttonClass()}>
          New lot
        </Link>
      </PageTitle>
      <FilterBar>
        <Input
          label="Search"
          name="q"
          type="search"
          placeholder="Lot number or product"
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
          {options(lotStatuses)}
        </Select>
        <Select
          label="Product"
          name="product"
          value={filters.get('product')}
          onChange={(e) => filters.set('product', e.target.value)}
        >
          <option value="">All</option>
          {products.data?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code} {p.name}
            </option>
          ))}
        </Select>
      </FilterBar>
      <Panel>
        <Loaded query={lots}>
          {(page) => (
            <>
              {page.items.length === 0 ? (
                <NoMatch filters={filters}>No lots yet. Record the first one with “New lot”.</NoMatch>
              ) : (
                <DataTable
                  caption="Lots"
                  rows={page.items}
                  rowKey={(lot) => lot.id}
                  columns={[
                    {
                      name: 'Lot',
                      oneLine: true,
                      cell: (lot) => <TextLink to={`/lots/${lot.id}`}>{lot.lotNumber}</TextLink>,
                    },
                    { name: 'Product', cell: (lot) => `${lot.productCode} ${lot.productName}` },
                    { name: 'Produced', oneLine: true, cell: (lot) => formatDate(lot.producedOn) },
                    { name: 'Quantity', number: true, cell: (lot) => lot.quantity },
                    { name: 'Status', cell: (lot) => <LotTag status={lot.status} /> },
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
