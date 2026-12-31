import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, data, type Schemas } from '../api/client'
import { daysAgo, formatMonth, formatShortMonth, today } from '../format'
import { t } from '../language'
import { Input, Select } from '../ui/form'
import { DataTable, Empty, FilterBar, Loaded, PageTitle, Panel, TextLink, useFilters } from '../ui/layout'
import { useProducts } from './queries'

export function ReportsPage() {
  const filters = useFilters()
  const products = useProducts()
  const from = filters.get('from') || daysAgo(182)
  const to = filters.get('to') || today()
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
      <PageTitle title={t.app.reports} />
      <FilterBar>
        {/* The fields keep an unfinished date. The report waits for a complete one. */}
        <Input
          label={t.reports.from}
          name="from"
          type="date"
          defaultValue={from}
          onChange={(e) => e.target.value && filters.set('from', e.target.value)}
        />
        <Input
          label={t.reports.to}
          name="to"
          type="date"
          defaultValue={to}
          onChange={(e) => e.target.value && filters.set('to', e.target.value)}
        />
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
      </FilterBar>
      <div className="mt-8 grid items-start gap-9 lg:grid-cols-[3fr_2fr] lg:gap-x-10">
        <div className="grid min-w-0 gap-9">
          <Panel title={t.reports.byMonth}>
            <Loaded query={months}>
              {(rows) => (rows.length === 0 ? <Empty>{t.reports.noLots}</Empty> : <Months all={withGaps(rows)} />)}
            </Loaded>
          </Panel>
          <Panel title={t.reports.byProduct}>
            <Loaded query={inspections}>
              {(all) => {
                const rows = all.filter((r) => !productId || r.productId === productId)
                if (rows.length === 0) return <Empty>{t.reports.noInspections}</Empty>
                return (
                  <DataTable
                    caption={t.reports.byProduct}
                    rows={rows}
                    rowKey={(r) => r.productId}
                    columns={[
                      {
                        name: t.common.product,
                        cell: (r) => (
                          <TextLink to={`/products/${r.productId}`}>{`${r.productCode} ${r.productName}`}</TextLink>
                        ),
                      },
                      { name: t.reports.completed, number: true, cell: (r) => r.completed },
                      { name: t.reports.rejected, number: true, cell: (r) => r.rejected },
                      { name: t.reports.share, number: true, cell: (r) => percent(r.rejected, r.completed) },
                    ]}
                  />
                )
              }}
            </Loaded>
          </Panel>
        </div>
        <Panel title={t.reports.byDefect}>
          <Loaded query={defects}>
            {(rows) => {
              if (rows.length === 0) return <Empty>{t.reports.noNonconformities}</Empty>
              const most = Math.max(...rows.map((r) => r.nonconformities))
              return (
                <DataTable
                  caption={t.reports.byDefect}
                  rows={rows}
                  rowKey={(r) => r.defectTypeId}
                  columns={[
                    {
                      name: t.common.defectType,
                      cell: (r) => (
                        <>
                          <TextLink to={`/nonconformities?defect=${r.defectTypeId}`}>{r.name}</TextLink>
                          <div aria-hidden="true" className="mt-2 h-1.5 bg-line">
                            <div
                              className="h-full bg-accent"
                              style={{ width: `${(r.nonconformities / most) * 100}%` }}
                            />
                          </div>
                        </>
                      ),
                    },
                    { name: t.reports.count, number: true, cell: (r) => <strong>{r.nonconformities}</strong> },
                    { name: t.reports.parts, number: true, cell: (r) => r.quantityAffected },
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

/** The first day of a month such as "2026-12-01". A calendar date, so the time zone of the reader does no harm. */
const firstDay = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1)
const nextMonth = (month: string) => {
  const [year = 0, number = 1] = month.split('-').map(Number)
  return number === 12 ? `${year + 1}-01-01` : `${year}-${String(number + 1).padStart(2, '0')}-01`
}
const percent = (part: number, all: number) => t.format.percent(Math.round((part / all) * 100))
const share = (r: { inspected: number; rejected: number }) =>
  r.inspected === 0 ? '' : percent(r.rejected, r.inspected)

/** The server leaves out months without a lot. On a time axis they need their place. */
export function withGaps(rows: Month[]): Month[] {
  const last = rows.at(-1)
  if (!last) return []
  const known = new Map(rows.map((r) => [r.month, r]))
  const all: Month[] = []
  for (let month = rows[0]?.month ?? last.month; month <= last.month; month = nextMonth(month))
    all.push(known.get(month) ?? { month, inspected: 0, rejected: 0 })
  return all
}

/** As many columns as can be read. Seven are enough for the period that the page starts with. */
const COLUMNS = 12
const COLUMNS_ON_A_PHONE = 7

/** The height of a column is the number of lots, its red part the rejected ones. The table has every month. */
function Months({ all }: { all: Month[] }) {
  const rows = all.slice(-COLUMNS)
  const cut = (columns: number, className: string) =>
    all.length > columns && (
      <p aria-hidden="true" className={`mt-1 text-muted ${className}`}>
        {t.reports.lastMonths(columns, all.length)}
      </p>
    )
  const most = Math.max(...rows.map((r) => r.inspected))
  const height = (lots: number) => ({ height: `${(lots / most) * 5}rem` })
  return (
    <>
      {cut(COLUMNS, 'max-sm:hidden')}
      {cut(COLUMNS_ON_A_PHONE, 'sm:hidden')}
      <ul aria-hidden="true" className="mt-4 mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
        <li className="flex items-center gap-2">
          <span className="size-2.5 bg-stop" />
          {t.reports.legendRejected}
        </li>
        <li className="flex items-center gap-2">
          <span className="size-2.5 bg-field" />
          {t.reports.accepted}
        </li>
      </ul>
      <div aria-hidden="true" className="flex items-end">
        {rows.map((r, i) => (
          <div
            key={r.month}
            className={`min-w-0 flex-1 text-center tabular-nums ${i < rows.length - COLUMNS_ON_A_PHONE ? 'max-sm:hidden' : ''}`}
          >
            <p className="mb-1.5 text-muted">{r.inspected || ''}</p>
            <div className="mx-1 grid gap-0.5 sm:mx-auto sm:w-3/5 sm:max-w-14">
              <div className="bg-field" style={height(r.inspected - r.rejected)} />
              {r.rejected > 0 && <div className="bg-stop" style={height(r.rejected)} />}
            </div>
            <div className="border-t border-field pt-1.5 leading-5">
              <p className="font-medium">{formatShortMonth(firstDay(r.month))}</p>
              <p className={r.rejected > 0 ? 'font-semibold text-stop' : 'text-muted'}>{share(r) || t.reports.none}</p>
            </div>
          </div>
        ))}
      </div>
      <table className="sr-only">
        <caption>{t.reports.byMonth}</caption>
        <thead>
          <tr>
            {[t.reports.month, t.reports.inspected, t.reports.rejected, t.reports.share].map((name) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {all.map((r) => (
            <tr key={r.month}>
              <th scope="row">{formatMonth(firstDay(r.month))}</th>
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
