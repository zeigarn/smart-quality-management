import type { UseQueryResult } from '@tanstack/react-query'
import { useEffect, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Button, ErrorMessage } from './form'

/** The heading of a page. It also names the browser tab. */
export function PageTitle({ title, above, children }: { title: string; above?: ReactNode; children?: ReactNode }) {
  useEffect(() => {
    document.title = `${title} | Smart Quality Management`
  }, [title])
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        {above && <div className="mb-1 text-muted">{above}</div>}
        <h1 className="break-words">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  )
}

export function Panel({ title, side, children }: { title?: string; side?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-md border border-line bg-paper p-4 sm:p-5">
      {(title || side) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && <h2>{title}</h2>}
          {side}
        </div>
      )}
      {children}
    </section>
  )
}

/** Names and values. Empty values are left out. */
export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className="@container">
      <dl className="grid gap-x-6 gap-y-3 @md:grid-cols-2">
        {items
          .filter(([, value]) => value !== null && value !== undefined && value !== '')
          .map(([name, value]) => (
            <div
              key={name}
              className={`min-w-0 ${typeof value === 'string' && value.length > 60 ? '@md:col-span-2' : ''}`}
            >
              <dt className="text-sm text-muted">{name}</dt>
              <dd className="break-words whitespace-pre-line">{value}</dd>
            </div>
          ))}
      </dl>
    </div>
  )
}

export const TextLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link
    to={to}
    className="font-medium text-steel underline decoration-line underline-offset-3 hover:decoration-current"
  >
    {children}
  </Link>
)

/** Shows the data, or what is happening instead of it. */
export function Loaded<T>({ query, children }: { query: UseQueryResult<T, Error>; children: (value: T) => ReactNode }) {
  if (query.data !== undefined) return children(query.data)
  if (query.isError)
    return (
      <div className="grid justify-items-start gap-3">
        <ErrorMessage error={query.error} />
        <Button look="secondary" onClick={() => void query.refetch()}>
          Try again
        </Button>
      </div>
    )
  return (
    <p role="status" className="py-6 text-muted">
      Loading…
    </p>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-muted">{children}</p>
}

interface Column<T> {
  name: string
  /** The first column names the row, so it becomes the headline of the card on a phone. */
  cell: (row: T) => ReactNode
  number?: boolean
  /** For numbers and dates, which are hard to read when they are broken into two lines. */
  oneLine?: boolean
  /** A button that says itself what it does, so its column has no visible heading. */
  action?: boolean
}

/** A table on a wide screen, and one card per row on a narrow one. */
export function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
}: {
  caption: string
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
}) {
  const [first, ...others] = columns
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-line">
              {columns.map((c) => (
                <th key={c.name} scope="col" className={`px-3 py-2 text-sm font-semibold text-muted ${align(c)}`}>
                  {c.action ? <span className="sr-only">{c.name}</span> : c.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className="border-b border-line last:border-0 hover:bg-wash/50">
                {columns.map((c) => (
                  <td key={c.name} className={`px-3 py-2 align-baseline ${align(c)}`}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-line md:hidden" aria-label={caption}>
        {rows.map((row) => (
          <li key={rowKey(row)} className="py-3">
            <div className="mb-1 font-semibold">{first?.cell(row)}</div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
              {others.map((c) => {
                const value = c.cell(row)
                if (value === null || value === '') return null
                if (c.action)
                  return (
                    <div key={c.name} className="col-span-2 mt-2">
                      {value}
                    </div>
                  )
                return (
                  <div key={c.name} className="col-span-2 grid grid-cols-subgrid items-baseline">
                    <dt className="text-muted">{c.name}</dt>
                    <dd className="min-w-0 break-words">{value}</dd>
                  </div>
                )
              })}
            </dl>
          </li>
        ))}
      </ul>
    </>
  )
}

const align = (c: { number?: boolean; oneLine?: boolean; action?: boolean }) =>
  `${c.number ? 'text-right tabular-nums' : c.action ? 'text-right' : ''} ${c.oneLine ? 'whitespace-nowrap' : ''}`

/** Keeps the filters of a list in the address, so a list can be bookmarked and "back" works. */
export function useFilters() {
  const [params, setParams] = useSearchParams()
  return {
    active: [...params.keys()].some((name) => name !== 'page'),
    clear: () => setParams({}),
    get: (name: string) => params.get(name) ?? '',
    page: Math.max(0, Number(params.get('page')) || 0),
    set(name: string, value: string) {
      setParams(
        (old) => {
          const next = new URLSearchParams(old)
          if (value) next.set(name, value)
          else next.delete(name)
          if (name !== 'page') next.delete('page')
          return next
        },
        { replace: name === 'q' },
      )
    },
  }
}

/** For a list that is empty: because of the filters, or because there is nothing yet. */
export function NoMatch({ filters, children }: { filters: ReturnType<typeof useFilters>; children: ReactNode }) {
  if (!filters.active) return <Empty>{children}</Empty>
  return (
    <div className="grid justify-items-start gap-3">
      <Empty>Nothing matches these filters.</Empty>
      <Button look="secondary" onClick={filters.clear}>
        Clear the filters
      </Button>
    </div>
  )
}

export function FilterBar({ children }: { children: ReactNode }) {
  return (
    <div role="search" className="mb-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {children}
    </div>
  )
}

export function Pages({
  page,
  size,
  total,
  onChange,
}: {
  page: number
  size: number
  total: number
  onChange: (page: number) => void
}) {
  if (total === 0) return null
  const last = Math.max(0, Math.ceil(total / size) - 1)
  return (
    <nav aria-label="Pages" className="mt-3 flex flex-wrap items-center justify-between gap-3">
      <p className="text-muted tabular-nums">
        {Math.min(total, page * size + 1)} to {Math.min(total, (page + 1) * size)} of {total}
      </p>
      {last > 0 && (
        <div className="flex gap-2">
          <Button look="secondary" disabled={page === 0} onClick={() => onChange(page - 1)}>
            Newer
          </Button>
          <Button look="secondary" disabled={page >= last} onClick={() => onChange(page + 1)}>
            Older
          </Button>
        </div>
      )}
    </nav>
  )
}
