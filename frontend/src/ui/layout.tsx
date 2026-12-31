import type { UseQueryResult } from '@tanstack/react-query'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { formatTime } from '../format'
import { t } from '../language'
import { Button, ErrorMessage } from './form'
import { Icon } from './icons'

/** The heading of a page. It also names the browser tab. */
export function PageTitle({ title, above, children }: { title: string; above?: ReactNode; children?: ReactNode }) {
  useEffect(() => {
    document.title = `${title} | Smart Quality Management`
  }, [title])
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 lg:mb-8">
      <div className="min-w-0">
        {above && <div className="mb-1.5 text-muted">{above}</div>}
        <h1 className="break-words">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
    </header>
  )
}

/** The way back to the list or record that a page belongs to. */
export const BackLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="-ml-1.5 inline-flex min-h-8 items-center gap-0.5 hover:underline">
    <Icon name="back" />
    {children}
  </Link>
)

/**
 * A part of a page. Lists lie open on the case, under a line of ink. A face plate is for what somebody operates:
 * measuring, deciding.
 */
export function Panel({
  title,
  side,
  plain,
  face,
  children,
}: {
  title?: string
  side?: ReactNode
  /** Without the line, for what brings its own or is only read once. */
  plain?: boolean
  face?: boolean
  children: ReactNode
}) {
  return (
    <section className="min-w-0">
      {(title || side) && (
        <div className="mb-2.5 flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {title && <h2>{title}</h2>}
          {side}
        </div>
      )}
      <div
        className={
          face ? 'rounded-2xl bg-paper p-5 shadow-surface sm:p-7' : plain ? '' : '-mx-3 border-t-2 border-ink px-3'
        }
      >
        {children}
      </div>
    </section>
  )
}

/** When something was done, and below it by whom. In one line the two would break at any place. */
export const Signed = ({ at, by }: { at: string; by: string | null }) => (
  <>
    {formatTime(at)} <span className="block font-normal text-muted">{t.layout.by(by)}</span>
  </>
)

/** Names and values: side by side where there is little room, otherwise in two columns. Empty values are left out. */
export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className="@container">
      <dl className="grid gap-x-8 gap-y-2.5 @sm:grid-cols-2 @sm:gap-y-3.5">
        {items
          .filter(([, value]) => value !== null && value !== undefined && value !== '')
          .map(([name, value]) => (
            <div
              key={name}
              className={`min-w-0 border-t border-line pt-2.5 @max-sm:grid @max-sm:grid-cols-[6.5rem_1fr] @max-sm:items-baseline @max-sm:gap-x-3 ${
                typeof value === 'string' && value.length > 60 ? '@sm:col-span-2' : ''
              }`}
            >
              <dt className="text-sm text-muted">{name}</dt>
              <dd className="font-medium break-words whitespace-pre-line">{value}</dd>
            </div>
          ))}
      </dl>
    </div>
  )
}

/** @param row the link that names a row. The whole row can then be clicked */
export const TextLink = ({ to, row, children }: { to: string; row?: boolean; children: ReactNode }) => (
  <Link
    to={to}
    className={
      row
        ? 'font-semibold decoration-2 underline-offset-4 after:absolute after:inset-0 hover:underline'
        : 'relative z-1 font-medium underline decoration-field underline-offset-4 hover:decoration-current'
    }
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
          {t.layout.tryAgain}
        </Button>
      </div>
    )
  return (
    <p role="status" className="py-5 text-muted">
      {t.layout.loading}
    </p>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-3 text-muted">{children}</p>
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
  const [first, ...others] = columns.filter((c) => !c.action)
  const actions = columns.filter((c) => c.action)
  return (
    <div className="-mx-3">
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.name} scope="col" className={`px-3 py-2.5 text-sm font-normal text-muted ${align(c)}`}>
                  {c.action ? <span className="sr-only">{c.name}</span> : c.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className="relative border-t border-line transition-colors hover:bg-paper">
                {columns.map((c) => (
                  <td key={c.name} className={`px-3 py-3.5 align-baseline ${align(c)}`}>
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
          <li key={rowKey(row)} className="relative px-3 py-3.5 active:bg-paper">
            <div className="mb-1 text-base font-semibold">{first?.cell(row)}</div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              {others.map((c) => {
                const value = c.cell(row)
                if (value === null || value === '') return null
                return (
                  <div key={c.name} className="col-span-2 grid grid-cols-subgrid items-baseline">
                    <dt className="text-muted">{c.name}</dt>
                    <dd className="min-w-0 break-words">{value}</dd>
                  </div>
                )
              })}
            </dl>
            {actions.map((c) => (
              <div key={c.name} className="mt-3">
                {c.cell(row)}
              </div>
            ))}
          </li>
        ))}
      </ul>
    </div>
  )
}

const align = (c: { number?: boolean; oneLine?: boolean; action?: boolean }) =>
  `${c.number ? 'text-right tabular-nums' : c.action ? 'text-right' : ''} ${c.oneLine ? 'whitespace-nowrap' : ''}`

/** Keeps the filters of a list in the address, so a list can be bookmarked and "back" works. */
export function useFilters() {
  const [params, setParams] = useSearchParams()
  const [round, setRound] = useState(0)
  return {
    active: [...params.keys()].some((name) => name !== 'page'),
    /** Changes when the filters are cleared. As a key it empties the fields that keep their own text. */
    round,
    clear() {
      setParams({})
      setRound((n) => n + 1)
    },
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

type Filters = ReturnType<typeof useFilters>

/** For a list that is empty: because of the filters, or because there is nothing yet. */
export function NoMatch({ filters, children }: { filters: Filters; children: ReactNode }) {
  if (!filters.active) return <Empty>{children}</Empty>
  return (
    <div className="grid justify-items-start gap-3">
      <Empty>{t.layout.noMatch}</Empty>
      <Button look="secondary" onClick={filters.clear}>
        {t.layout.clear}
      </Button>
    </div>
  )
}

export function FilterBar({ children }: { children: ReactNode }) {
  return (
    <div role="search" className="mb-5 grid grid-cols-2 gap-x-3 gap-y-4 lg:grid-cols-4">
      {children}
    </div>
  )
}

/** The field keeps its own text. The address follows, and is too slow to write back into a field in use. */
export function Search({ filters, placeholder }: { filters: Filters; placeholder: string }) {
  const id = useId()
  return (
    <div className="col-span-2">
      <label htmlFor={id} className="mb-1.5 block font-medium">
        {t.layout.search}
      </label>
      <div className="relative">
        <Icon name="search" className="pointer-events-none absolute top-3.5 left-3.5 size-5 text-muted" />
        <input
          key={filters.round}
          id={id}
          type="search"
          placeholder={placeholder}
          defaultValue={filters.get('q')}
          onChange={(e) => filters.set('q', e.target.value)}
          className="min-h-12 w-full rounded-xl border border-field py-2 pr-3 pl-10.5 transition-colors placeholder:text-muted hover:border-ink"
        />
      </div>
    </div>
  )
}

/** The status of a list, one touch away. */
export function StatusFilter({ filters, labels }: { filters: Filters; labels: Record<string, string> }) {
  const value = filters.get('status')
  return (
    <fieldset className="col-span-full min-w-0">
      <legend className="sr-only">{t.common.status}</legend>
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:-mx-1 sm:flex-wrap sm:px-1">
        {Object.entries({ '': t.common.all, ...labels }).map(([status, label]) => (
          <label
            key={status}
            className={`relative inline-flex min-h-11 shrink-0 items-center rounded-xl px-3.5 font-medium transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${
              value === status ? 'bg-ink text-ground' : 'shadow-[inset_0_0_0_1px_var(--color-field)] hover:bg-paper'
            }`}
          >
            <input
              type="radio"
              name="status"
              className="absolute inset-0 cursor-pointer opacity-0"
              checked={value === status}
              onChange={() => filters.set('status', status)}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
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
  const last = Math.max(0, Math.ceil(total / size) - 1)
  if (total === 0 && page === 0) return null
  return (
    <nav
      aria-label={t.layout.pages}
      className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"
    >
      <p className="text-muted tabular-nums">
        {page > last
          ? t.layout.nothingLeft(total)
          : t.layout.range(page * size + 1, Math.min(total, (page + 1) * size), total)}
      </p>
      {(last > 0 || page > 0) && (
        <div className="flex gap-2">
          <Button look="secondary" disabled={page === 0} onClick={() => onChange(Math.min(page - 1, last))}>
            {t.layout.newer}
          </Button>
          <Button look="secondary" disabled={page >= last} onClick={() => onChange(page + 1)}>
            {t.layout.older}
          </Button>
        </div>
      )}
    </nav>
  )
}
