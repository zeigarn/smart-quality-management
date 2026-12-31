import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, data, type Schemas } from '../api/client'
import { daysAgo, isoDate } from '../format'
import { Input, Select } from '../ui/form'
import { DataTable, Empty, FilterBar, Loaded, PageTitle, Panel, TextLink, useFilters } from '../ui/layout'
import { useProducts } from './queries'

export function ReportsPage() {
  const filters = useFilters()
  const products = useProducts()
  const from = filters.get('from') || daysAgo(182)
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
  const months = useQuery({
    queryKey: ['reports', 'months', from, to, productId],
    queryFn: () => data(api.GET('/api/reports/months', { params: { query: { from, to, productId } } })),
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
      <div className="mt-8 grid items-start gap-9 lg:grid-cols-[3fr_2fr] lg:gap-x-10">
        <div className="grid min-w-0 gap-9">
          <Panel title="Inspected lots by month of production">
            <Loaded query={months}>
              {(rows) =>
                rows.length === 0 ? (
                  <Empty>No lot from these days has been inspected.</Empty>
                ) : (
                  <Months rows={withGaps(rows).slice(-12)} />
                )
              }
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
        <Panel title="Nonconformities by defect type">
          <Loaded query={defects}>
            {(rows) => {
              if (rows.length === 0) return <Empty>No nonconformities in these days.</Empty>
              const most = Math.max(...rows.map((r) => r.nonconformities))
              return (
                <DataTable
                  caption="Nonconformities by defect type"
                  rows={rows}
                  rowKey={(r) => r.defectTypeId}
                  columns={[
                    {
                      name: 'Defect type',
                      cell: (r) => (
                        <>
                          <TextLink to={`/nonconformities?defect=${r.defectTypeId}`}>{r.name}</TextLink>
                          <div aria-hidden="true" className="mt-2 h-1.5 rounded-full bg-wash">
                            <div
                              className="h-full rounded-full bg-accent"
                              style={{ width: `${(r.nonconformities / most) * 100}%` }}
                            />
                          </div>
                        </>
                      ),
                    },
                    { name: 'Number', number: true, cell: (r) => <strong>{r.nonconformities}</strong> },
                    { name: 'Parts', number: true, cell: (r) => r.quantityAffected },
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

type Month = Schemas['MonthCount']

const shortMonth = new Intl.DateTimeFormat('en-GB', { month: 'short' })
const longMonth = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' })
/** The first day of a month such as "2026-12-01", in the time zone of the reader. */
const firstDay = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1)
const share = (r: { inspected: number; rejected: number }) =>
  r.inspected === 0 ? '' : `${Math.round((r.rejected / r.inspected) * 100)}%`

/** The server leaves out months without a lot. On a time axis they need their place. */
export function withGaps(rows: Month[]): Month[] {
  const last = rows.at(-1)
  if (!last) return []
  const known = new Map(rows.map((r) => [r.month, r]))
  const all: Month[] = []
  for (const day = firstDay(rows[0]?.month ?? last.month); isoDate(day) <= last.month; day.setMonth(day.getMonth() + 1))
    all.push(known.get(isoDate(day)) ?? { month: isoDate(day), inspected: 0, rejected: 0 })
  return all
}

/** The height of a column is the number of lots, its red part the rejected ones. */
function Months({ rows }: { rows: Month[] }) {
  const most = Math.max(...rows.map((r) => r.inspected))
  const height = (lots: number) => ({ height: `${(lots / most) * 5}rem` })
  return (
    <>
      <ul aria-hidden="true" className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
        <li className="flex items-center gap-2">
          <span className="size-2.5 rounded-xs bg-stop" />
          Rejected by an inspection
        </li>
        <li className="flex items-center gap-2">
          <span className="size-2.5 rounded-xs bg-accent/25" />
          Accepted
        </li>
      </ul>
      <div aria-hidden="true" className="flex items-end">
        {rows.map((r, i) => (
          <div
            key={r.month}
            className={`min-w-0 flex-1 text-center tabular-nums ${i < rows.length - 6 ? 'max-sm:hidden' : ''}`}
          >
            <p className="mb-1.5 font-semibold">{share(r)}</p>
            <div className="mx-1 grid gap-0.5 overflow-hidden rounded-t-lg sm:mx-auto sm:w-3/5 sm:max-w-14">
              <div className="bg-accent/25" style={height(r.inspected - r.rejected)} />
              {r.rejected > 0 && <div className="bg-stop" style={height(r.rejected)} />}
            </div>
            <div className="border-t border-field pt-1.5 leading-5">
              <p className="font-medium">{shortMonth.format(firstDay(r.month))}</p>
              <p className="text-sm text-muted">{r.inspected === 0 ? 'none' : `${r.rejected} of ${r.inspected}`}</p>
            </div>
          </div>
        ))}
      </div>
      <table className="sr-only">
        <caption>Inspected lots by month of production</caption>
        <thead>
          <tr>
            {['Month', 'Inspected', 'Rejected', 'Share'].map((name) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.month}>
              <th scope="row">{longMonth.format(firstDay(r.month))}</th>
              <td>{r.inspected}</td>
              <td>{r.rejected}</td>
              <td>{share(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
