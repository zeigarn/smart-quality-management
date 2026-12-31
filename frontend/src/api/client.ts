import createClient from 'openapi-fetch'
import type { components, paths } from './schema'

export type Schemas = components['schemas']
export type Role = Schemas['Me']['role']

export interface FieldError {
  field: string
  message: string
}

/** What the server says when it does not do what was asked. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: FieldError[] = [],
  ) {
    super(message)
  }
}

export const api = createClient<paths>({ baseUrl: globalThis.location?.origin ?? '' })

function csrfToken() {
  return /(?:^|; )XSRF-TOKEN=([^;]+)/.exec(document.cookie)?.[1]
}

api.use({
  onRequest({ request }) {
    const token = csrfToken()
    if (token && request.method !== 'GET') request.headers.set('X-XSRF-TOKEN', token)
    return request
  },
})

interface Answer<T> {
  data?: T
  error?: unknown
  response: Response
}

/** Turns an answer into its data, or throws an ApiError that the pages can show. */
export async function data<T>(answer: Promise<Answer<T>>): Promise<T> {
  let result: Answer<T>
  try {
    result = await answer
  } catch {
    throw new ApiError(0, 'offline', 'The server cannot be reached. Check the connection and try again.')
  }
  if (result.response.ok) return result.data as T
  const problem = (result.error ?? {}) as { code?: string; detail?: string; errors?: FieldError[] }
  throw new ApiError(
    result.response.status,
    problem.code ?? 'unknown',
    problem.detail ?? 'The server could not do this. Try again later.',
    problem.errors,
  )
}

/** All pages of a list that belongs to one record. Such lists are short, and a part of them would mislead. */
export async function everything<T>(load: (page: number) => Promise<Answer<{ items: T[]; total: number }>>) {
  const items: T[] = []
  for (let page = 0; ; page++) {
    const answer = await data(load(page))
    items.push(...answer.items)
    if (answer.items.length === 0 || items.length >= answer.total) return items
  }
}
