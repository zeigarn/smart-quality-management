import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { App } from '../src/App'

function showApp(fetchMock: typeof fetch) {
  vi.stubGlobal('fetch', fetchMock)
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  )
}

test('says that the system is running', async () => {
  showApp(async () => Response.json({ status: 'UP' }))
  expect(await screen.findByText('The system is running.')).toBeInTheDocument()
})

test('says that the database is the problem when the server answers 503', async () => {
  showApp(async () => Response.json({ status: 'DOWN' }, { status: 503 }))
  expect(await screen.findByText(/cannot use its database/)).toBeInTheDocument()
})

test('says that the server cannot be reached', async () => {
  showApp(async () => Promise.reject(new TypeError('Failed to fetch')))
  expect(await screen.findByText(/cannot be reached/)).toBeInTheDocument()
})
