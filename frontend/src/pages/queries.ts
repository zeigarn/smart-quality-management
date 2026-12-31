import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, data } from '../api/client'

/** Lists for choosing something, used by several pages. */
export const useProducts = () =>
  useQuery({ queryKey: ['products'], queryFn: () => data(api.GET('/api/products')), staleTime: 60_000 })

export const useDefectTypes = () =>
  useQuery({ queryKey: ['defect-types'], queryFn: () => data(api.GET('/api/defect-types')), staleTime: 60_000 })

export const usePeople = (enabled = true) =>
  useQuery({ queryKey: ['people'], queryFn: () => data(api.GET('/api/people')), staleTime: 60_000, enabled })

/** One change often shows on several pages: a completed inspection changes the lot, the lists and the figures. */
export function useRefresh() {
  const client = useQueryClient()
  return () => client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== 'me' })
}
