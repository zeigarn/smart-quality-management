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
  me: {
    id: 'u1',
    email: 'olga@example.com',
    fullName: 'Olga',
    role: 'OPERATOR',
    mustChangePassword: false,
    timeZone: 'Europe/Rome',
  },
  signedIn: true,
  version: 0,
  values: new Map<number, number>(),
  /** As they were sent. A value that a test has put here itself does not say how exact it is. */
  decimals: new Map<number, number | null>(),
  everyPart: false,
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
    everyPart: server.everyPart,
    measurements: [...server.values].map(([sampleNo, numericValue]) => ({
      characteristicId: 'c1',
      sampleNo,
      numericValue,
      decimals: server.decimals.get(sampleNo) ?? null,
      attributeOk: null,
      conforming: numericValue <= 21,
      recordedByName: 'Enzo',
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
    measurements: { sampleNo: number; numericValue: number; decimals: number | null }[]
  }
  if (path === 'PUT /api/inspections/i1/measurements') {
    const values = new Map(body.measurements.map((m) => [m.sampleNo, m.numericValue]))
    const saved = server.save(body.version, values)
    if (saved) server.decimals = new Map(body.measurements.map((m) => [m.sampleNo, m.decimals]))
    return saved ? Response.json(inspection()) : problem(409, 'stale')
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
  Object.assign(server, {
    signedIn: true,
    version: 0,
    values: new Map(),
    decimals: new Map(),
    everyPart: false,
    status: 'IN_PROGRESS',
  })
  sessionStorage.clear()
  fetch.mockImplementation(answer)
  vi.stubGlobal('scrollTo', vi.fn())
  Element.prototype.scrollIntoView = vi.fn()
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

it('keeps the saved value when a new one cannot be read', async () => {
  server.values = new Map([
    [1, 20.1],
    [2, 19.99],
  ])
  open()
  await userEvent.type(await sample(2), '20.00')
  expect(await sample(2)).toHaveValue('19.9920.00')
  await userEvent.type(await sample(3), '20.3')
  await press('Save')
  expect(await screen.findByText('Saved, but not the value that cannot be read')).toBeInTheDocument()
  expect(server.values).toEqual(
    new Map([
      [1, 20.1],
      [2, 19.99],
      [3, 20.3],
    ]),
  )
  expect(screen.getByText(/not saved yet/)).toBeInTheDocument()
})

it('shows a value as exactly as it was measured, also after it was saved', async () => {
  server.values = new Map([[3, 20.5]])
  const first = open()
  await userEvent.type(await sample(1), '20.00')
  await userEvent.type(await sample(2), '20')
  await press('Save')
  await waitFor(() => expect(server.values.size).toBe(3))
  // Nobody has said it for the third one, and saving the others does not invent it.
  expect([...server.decimals]).toEqual([
    [1, 2],
    [2, 0],
    [3, null],
  ])
  first.unmount()
  open()
  expect(await sample(1)).toHaveValue('20.00')
  expect(await sample(2)).toHaveValue('20')
  expect(await sample(3)).toHaveValue('20.5')
  expect(screen.queryByText(/not saved yet/)).not.toBeInTheDocument()

  // The same number, measured again with a better instrument.
  await userEvent.type(await sample(2), '.000')
  expect(screen.getByText(/not saved yet/)).toBeInTheDocument()
  await press('Save')
  await waitFor(() => expect(server.decimals.get(2)).toBe(3))
})

it('says how many parts are affected at the least, and why every part is measured', async () => {
  server.everyPart = true
  open()
  expect(await screen.findByText(/so every part is measured/)).toBeInTheDocument()
  await userEvent.type(await sample(1), '22')
  await userEvent.type(await sample(2), '22')
  await userEvent.type(await sample(3), '20')
  await press('Complete')
  expect(await screen.findByLabelText('Parts affected')).toHaveAccessibleDescription(
    'Of 100 in the lot, at least the 2 samples that failed',
  )
})

it('replaces the old value of the next field', async () => {
  server.values = new Map([[2, 19.99]])
  open()
  await userEvent.type(await sample(1), '20.1{Enter}20.00')
  expect(await sample(2)).toHaveValue('20.00')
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

/** The value that another person has saved for the same sample, and the own one that is not saved. */
const mine = { name: 'Diameter, sample 1: 20.1 Yours' }
const theirs = { name: 'Diameter, sample 1: 20.3 Enzo' }

it('asks which value counts when someone else has measured the same sample while the page was closed', async () => {
  const first = open()
  await userEvent.type(await sample(1), '20.1')
  first.unmount()
  server.save(0, new Map([[1, 20.3]]))

  // Leaving again without a decision does not make one.
  const second = open()
  expect(await screen.findByRole('button', theirs)).toBeInTheDocument()
  second.unmount()
  open()
  expect(await screen.findByRole('button', theirs)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Complete' })).toBeDisabled()
  expect(server.values).toEqual(new Map([[1, 20.3]]))

  await userEvent.click(screen.getByRole('button', mine))
  expect(await sample(1)).toHaveValue('20.1')
  await press('Save')
  await waitFor(() => expect(server.values).toEqual(new Map([[1, 20.1]])))
})

it('asks which value counts when a save is refused, and does not touch the other fields', async () => {
  open()
  await userEvent.type(await sample(1), '20.1')
  await userEvent.type(await sample(2), '20.2')
  server.save(
    0,
    new Map([
      [1, 20.3],
      [3, 19.5],
    ]),
  )
  await press('Save')
  await press('Load the values of the others')
  await userEvent.click(await screen.findByRole('button', theirs))
  expect(await sample(1)).toHaveValue('20.3')
  expect(await sample(2)).toHaveValue('20.2')
  expect(await sample(3)).toHaveValue('19.5')
  await press('Save')
  await waitFor(() => expect(server.values.get(2)).toBe(20.2))
  expect(server.values.get(1)).toBe(20.3)
})

it('keeps what is typed while the values of the others are on their way', async () => {
  open()
  await userEvent.type(await sample(1), '20.1')
  server.save(0, new Map([[2, 20.2]]))
  await press('Save')
  let arrive = () => {}
  const waiting = new Promise<void>((resolve) => (arrive = resolve))
  fetch.mockImplementation(async (request) => {
    await waiting
    return answer(request)
  })
  await press('Load the values of the others')
  await userEvent.type(await sample(3), '19.5')
  arrive()
  await waitFor(async () => expect(await sample(2)).toHaveValue('20.2'))
  expect(await sample(1)).toHaveValue('20.1')
  expect(await sample(3)).toHaveValue('19.5')
})

it('does not ask when both have measured the same, or when only one has changed the value', async () => {
  server.values = new Map([[2, 20.2]])
  const first = open()
  await userEvent.type(await sample(1), '20,10')
  await userEvent.clear(await sample(2))
  await userEvent.type(await sample(2), '20.4')
  first.unmount()
  server.save(
    0,
    new Map([
      [1, 20.1],
      [2, 20.2],
    ]),
  )
  open()
  expect(await sample(1)).toHaveValue('20.1')
  expect(await sample(2)).toHaveValue('20.4')
  expect(screen.queryByRole('button', { name: /Yours/ })).not.toBeInTheDocument()
})

it('asks about a draft of version 1.0.0, which does not tell what the value was before', async () => {
  sessionStorage.setItem('measurements i1 u1', JSON.stringify({ 'c1/1': '20.1', 'c1/2': '20.2' }))
  server.values = new Map([[1, 20.3]])
  open()
  expect(await screen.findByRole('button', theirs)).toBeInTheDocument()
  expect(await sample(2)).toHaveValue('20.2')
})

it('shows what was not saved when someone else has finished the inspection', async () => {
  open()
  await userEvent.type(await sample(1), '20.1')
  server.save(0, new Map([[1, 20.3]]))
  server.status = 'COMPLETED'
  await press('Save')
  await press('Load the values of the others')
  expect(await screen.findByText('Diameter, sample 1: 20.1')).toBeInTheDocument()
  await press('Discard them')
  expect(screen.queryByText('Diameter, sample 1: 20.1')).not.toBeInTheDocument()
  expect(sessionStorage).toHaveLength(0)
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
