import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'
import { App } from '../src/App'

// The API client takes "fetch" when it is loaded, so it is replaced before that.
const fetch = vi.hoisted(() => {
  const replacement = vi.fn<(request: Request) => Promise<Response>>()
  globalThis.fetch = replacement as unknown as typeof globalThis.fetch
  return replacement
})

/**
 * The real application against a small copy of the server. It keeps the two rules that matter here: a save replaces all
 * values, and it is refused if it is based on an older version.
 */
const server = {
  me: { id: 'u1', email: 'olga@example.com', fullName: 'Olga', role: 'OPERATOR', mustChangePassword: false },
  signedIn: true,
  version: 0,
  values: new Map<number, number>(),
  status: 'IN_PROGRESS',
  save(version: number, values: Map<number, number>) {
    if (version !== this.version) return false
    this.values = values
    this.version++
    return true
  },
}

function inspection() {
  return {
    summary: {
      id: 'i1',
      lotId: 'l1',
      lotNumber: '26-1',
      lotQuantity: 100,
      productCode: 'SH',
      productName: 'Shaft',
      planId: 'p1',
      planRevision: 1,
      status: server.status,
      result: server.status === 'COMPLETED' ? 'ACCEPTED' : null,
      startedByName: 'Olga',
      startedAt: '2026-12-31T08:00:00Z',
      finishedByName: null,
      finishedAt: null,
      cancelReason: null,
      nonconformityId: null,
      nonconformityNumber: null,
      version: server.version,
    },
    plan: {
      id: 'p1',
      productId: 'x',
      revision: 1,
      characteristics: [
        { id: 'c1', name: 'Diameter', kind: 'NUMERIC', unit: 'mm', lowerLimit: 19, upperLimit: 21, sampleSize: 3 },
      ],
    },
    measurements: [...server.values].map(([sampleNo, numericValue]) => ({
      characteristicId: 'c1',
      sampleNo,
      numericValue,
      attributeOk: null,
      conforming: numericValue <= 21,
      recordedByName: 'Olga',
    })),
  }
}

async function answer(request: Request): Promise<Response> {
  const path = `${request.method} ${new URL(request.url).pathname}`
  const problem = (status: number, code: string) => Response.json({ code, detail: code }, { status })
  if (path === 'POST /api/session') {
    server.signedIn = true
    return Response.json(server.me)
  }
  if (!server.signedIn) return problem(401, 'signed-out')
  if (path === 'GET /api/me') return Response.json(server.me)
  if (path === 'GET /api/inspections/i1') return Response.json(inspection())
  const body = (await request.json().catch(() => ({}))) as {
    version: number
    measurements: { sampleNo: number; numericValue: number }[]
  }
  if (path === 'PUT /api/inspections/i1/measurements') {
    const values = new Map(body.measurements.map((m) => [m.sampleNo, m.numericValue]))
    return server.save(body.version, values) ? Response.json(inspection()) : problem(409, 'stale')
  }
  if (path === 'POST /api/inspections/i1/complete') {
    if (body.version !== server.version) return problem(409, 'stale')
    server.status = 'COMPLETED'
    return Response.json(inspection())
  }
  return Response.json([])
}

function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const page = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/inspections/i1']}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { client, ...page }
}

const sample = (n: number) => screen.findByRole('textbox', { name: `Diameter, sample ${n}` })
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }))

beforeEach(() => {
  Object.assign(server, { signedIn: true, version: 0, values: new Map(), status: 'IN_PROGRESS' })
  sessionStorage.clear()
  fetch.mockImplementation(answer)
  vi.stubGlobal('scrollTo', vi.fn())
  // jsdom knows the element, but not these two functions.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
})

it('never removes what someone else has measured in the meantime', async () => {
  const { client } = open()
  await userEvent.type(await sample(1), '20.1')
  server.save(0, new Map([[2, 20.2]]))
  // The page loads the newer state, for example after the connection was lost for a moment.
  await client.invalidateQueries()
  await press('Save')

  expect(await screen.findByText(/Someone else saved values/)).toBeInTheDocument()
  expect(server.values).toEqual(new Map([[2, 20.2]]))
  await press('Load the values of the others')
  await waitFor(async () => expect(await sample(2)).toHaveValue('20.2'))
  expect(await sample(1)).toHaveValue('20.1')
  await press('Save')
  await waitFor(() =>
    expect(server.values).toEqual(
      new Map([
        [1, 20.1],
        [2, 20.2],
      ]),
    ),
  )
})

it('knows that everything is saved, in whatever order it was typed', async () => {
  open()
  await userEvent.type(await sample(2), '20,2')
  await userEvent.type(await sample(1), '20.10')
  expect(screen.getByText(/not saved yet/)).toBeInTheDocument()
  await press('Save')
  await waitFor(() => expect(screen.queryByText(/not saved yet/)).not.toBeInTheDocument())
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
})

it('keeps unsaved values when someone leaves the page and comes back', async () => {
  const first = open()
  await userEvent.type(await sample(1), '20.1')
  first.unmount()
  open()
  expect(await sample(1)).toHaveValue('20.1')
  expect(screen.getByText(/not saved yet/)).toBeInTheDocument()
})

it('asks for the password over the page when the session has ended, and loses nothing', async () => {
  open()
  await userEvent.type(await sample(1), '20.1')
  server.signedIn = false
  await press('Save')
  const dialog = await screen.findByRole('dialog', { name: 'Sign in again' })
  expect(within(dialog).getByLabelText('E-mail address')).toHaveValue('olga@example.com')
  await userEvent.type(within(dialog).getByLabelText('Password'), 'secret')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Sign in' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(await sample(1)).toHaveValue('20.1')
  await press('Save')
  await waitFor(() => expect(server.values).toEqual(new Map([[1, 20.1]])))
})

it('does not call a value good that the server refuses', async () => {
  open()
  await userEvent.type(await sample(1), '20.12345')
  expect(await sample(1)).toHaveAccessibleDescription('At most 4 decimals')
})
