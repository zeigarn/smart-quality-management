import { QueryClient } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { api, ApiError, data, everything, type Role } from '../src/api/client'
import { MeProvider, switchPerson, useCan, type Me } from '../src/session'

const me = (role: Role) => ({ id: '1', name: 'Somebody', role }) as unknown as Me

function Allowed() {
  const allowed = Object.entries(useCan()).filter(([, may]) => may)
  return <p>{allowed.map(([name]) => name).join(' ')}</p>
}

it.each<[Role, string]>([
  ['OPERATOR', 'workOnQuality'],
  ['ENGINEER', 'workOnQuality decide'],
  ['MANAGER', 'workOnQuality decide approve readAudit'],
  ['ADMIN', 'readAudit manageUsers'],
])('%s sees only what the role may do', (role, allowed) => {
  render(
    <MeProvider me={me(role)}>
      <Allowed />
    </MeProvider>,
  )
  expect(screen.getByText(allowed)).toBeInTheDocument()
})

it('forgets the data of the person before', () => {
  const client = new QueryClient()
  client.setQueryData(['me'], me('ADMIN'))
  client.setQueryData(['users'], ['secret'])
  switchPerson(client, me('OPERATOR'))
  expect(client.getQueryData(['users'])).toBeUndefined()
  expect(client.getQueryData(['me'])).toEqual(me('OPERATOR'))
})

afterEach(() => {
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
})

it('sends the CSRF token with a change, and not when it only reads', async () => {
  document.cookie = 'XSRF-TOKEN=token-1'
  const fetch = vi.fn<(request: Request) => Promise<Response>>(() => Promise.resolve(Response.json({})))
  await api.DELETE('/api/session', { fetch })
  await api.GET('/api/me', { fetch })
  const sent = fetch.mock.calls.map(([request]) => request.headers.get('X-XSRF-TOKEN'))
  expect(sent).toEqual(['token-1', null])
})

it('turns every kind of failure into a message', async () => {
  const problem = { code: 'stale', detail: 'Someone else changed this record.' }
  const refused = Promise.resolve({ error: problem, response: new Response(null, { status: 409 }) })
  await expect(data(refused)).rejects.toMatchObject({ status: 409, code: 'stale', message: problem.detail })

  const broken = Promise.resolve({ error: '<html>', response: new Response(null, { status: 502 }) })
  await expect(data(broken)).rejects.toMatchObject({ status: 502, code: 'unknown' })

  await expect(data(Promise.reject(new TypeError('Failed to fetch')))).rejects.toBeInstanceOf(ApiError)
})

it('collects all pages of a list', async () => {
  const load = vi.fn((page: number) =>
    Promise.resolve({
      data: { items: page < 2 ? Array.from({ length: 25 }, (_, i) => page * 25 + i) : [50], total: 51 },
      response: new Response(),
    }),
  )
  expect(await everything(load)).toHaveLength(51)
  expect(load).toHaveBeenCalledTimes(3)
})
