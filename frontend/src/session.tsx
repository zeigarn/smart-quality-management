import { useQuery, type QueryClient } from '@tanstack/react-query'
import { createContext, useContext, type ReactNode } from 'react'
import { api, ApiError, data, type Role, type Schemas } from './api/client'
import { setTimeZone } from './format'

export type Me = Schemas['Me']

const MeContext = createContext<Me | null>(null)

/** The signed-in person, or null. */
export function useMeQuery() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        return await data(api.GET('/api/me'))
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null
        throw error
      }
    },
    staleTime: 60_000,
  })
}

export function MeProvider({ me, children }: { me: Me; children: ReactNode }) {
  setTimeZone(me.timeZone)
  return <MeContext value={me}>{children}</MeContext>
}

export function useMe(): Me {
  const me = useContext(MeContext)
  if (!me) throw new Error('This page needs a signed-in person')
  return me
}

/** Leaves with a new page, so that nothing of this person stays in memory. */
export async function signOut() {
  await data(api.DELETE('/api/session'))
  window.location.assign('/')
}

/** Forgets the data of the person before, so it never shows up for the next one at the same computer. */
export function switchPerson(client: QueryClient, me: Me) {
  client.setQueryData(['me'], me)
  client.removeQueries({ predicate: (query) => query.queryKey[0] !== 'me' })
}

/** Decides only what is shown. The server checks every request itself. */
export function useCan() {
  const { role } = useMe()
  const oneOf = (...roles: Role[]) => roles.includes(role)
  return {
    workOnQuality: oneOf('OPERATOR', 'ENGINEER', 'MANAGER'),
    decide: oneOf('ENGINEER', 'MANAGER'),
    approve: oneOf('MANAGER'),
    readAudit: oneOf('MANAGER', 'ADMIN'),
    manageUsers: oneOf('ADMIN'),
  }
}
