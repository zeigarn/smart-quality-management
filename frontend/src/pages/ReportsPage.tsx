import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, data } from '../api/client'
import { daysAgo, isoDate } from '../format'
import { Input, Select } from '../ui/form'
import { DataTable, Empty, FilterBar, Loaded, PageTitle, Panel, TextLink, useFilters } from '../ui/layout'
import { useProducts } from './queries'

export function ReportsPage() {
  const filters = useFilters()
  const products = useProducts()
  const from = filters.get('from') || daysAgo(90)
  const to = filters.get('to') || isoDate(new Date())
  const productId = filters.get('product') || undefined
  const defects = useQuery({
    queryKey: ['reports', 'defects', from, to, productId],
    queryFn: () => data(api.GET('/api/reports/defects', { params: { query: { from, to, productId } } })),
    placeholderData: keepPreviousData,
  })
  const inspections = useQuery({
    queryKey: ['reports', 'inspections', from, to],
    queryFn: () => data(api.GET('/api/reports/inspections', { params: { query: { from, to } } })),
    placeholderData: keepPreviousData,
  })
  return (
    <>
      <PageTitle title="Reports" />
      <FilterBar>
        {/* The fields keep an unfinished date. The report waits for a complete one. */}
        <Input
          label="From"
          name="from"
          type="date"
          defaultValue={from}
          onChange={(e) => e.target.value && filters.set('from', e.target.value)}
        />
        <Input
          label="To"
          name="to"
          type="date"
          defaultValue={to}
          onChange={(e) => e.target.value && filters.set('to', e.target.value)}
        />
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
      <div className="mt-9 grid items-start gap-9 lg:grid-cols-[5fr_6fr]">
        <Panel title="Defect types by number of nonconformities">
          <Loaded query={defects}>
            {(rows) => {
              if (rows.length === 0) return <Empty>No nonconformities in these days.</Empty>
              const most = Math.max(...rows.map((r) => r.nonconformities))
              return (
                <ul className="grid gap-5">
                  {rows.map((r) => (
                    <li key={r.defectTypeId}>
                      <div className="flex justify-between gap-3">
                        <TextLink to={`/nonconformities?defect=${r.defectTypeId}`}>{r.name}</TextLink>
                        <span className="tabular-nums">
                          <strong>{r.nonconformities}</strong>
                          <span className="text-muted">, {r.quantityAffected} parts</span>
                        </span>
                      </div>
                      <div aria-hidden="true" className="mt-2 h-2 rounded-full bg-wash">
                        <div
                          className="h-full rounded-full bg-accent"
                          style={{ width: `${(r.nonconformities / most) * 100}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )
            }}
          </Loaded>
        </Panel>
        <Panel title="Rejected inspections by product">
          <Loaded query={inspections}>
            {(all) => {
              const rows = all.filter((r) => !productId || r.productId === productId)
              if (rows.length === 0) return <Empty>No completed inspections in these days.</Empty>
              return (
                <DataTable
                  caption="Rejected inspections by product"
                  rows={rows}
                  rowKey={(r) => r.productId}
                  columns={[
                    {
                      name: 'Product',
                      cell: (r) => (
                        <TextLink to={`/products/${r.productId}`}>{`${r.productCode} ${r.productName}`}</TextLink>
                      ),
                    },
                    { name: 'Completed', number: true, cell: (r) => r.completed },
                    { name: 'Rejected', number: true, cell: (r) => r.rejected },
                    { name: 'Share', number: true, cell: (r) => `${Math.round((r.rejected / r.completed) * 100)}%` },
                  ]}
                />
              )
            }}
          </Loaded>
        </Panel>
      </div>
    </>
  )
}
