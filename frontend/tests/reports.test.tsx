import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'
import { ReportsPage } from '../src/pages/ReportsPage'

// The API client takes "fetch" when it is loaded, so it is replaced before that.
const fetch = vi.hoisted(() => {
  const replacement = vi.fn<(request: Request) => Promise<Response>>()
  globalThis.fetch = replacement as unknown as typeof globalThis.fetch
  return replacement
})

/** A lot in every month up to December 2026. */
function open(months: number) {
  const rows = Array.from({ length: months }, (_, i) => {
    const month = new Date(Date.UTC(2026, 12 - months + i, 1)).toISOString().slice(0, 10)
    return { month, inspected: 1, rejected: 0 }
  })
  fetch.mockImplementation((request) =>
    Promise.resolve(Response.json(new URL(request.url).pathname.endsWith('/months') ? rows : [])),
  )
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ReportsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return screen.findByRole('table', { name: 'Inspected lots by month of production' })
}

it('says when the chart leaves out months, and the table has them all', async () => {
  const table = await open(30)
  expect(within(table).getAllByRole('row')).toHaveLength(31)
  // One sentence for a computer and one for a phone. The style sheet shows one of them.
  expect(screen.getAllByText(/^The last \d+ of 30 months\./).map((p) => p.textContent.slice(0, 12))).toEqual([
    'The last 12 ',
    'The last 7 o',
  ])
})

it('says nothing when every month is there', async () => {
  await open(7)
  expect(screen.queryByText(/^The last/)).not.toBeInTheDocument()
})
