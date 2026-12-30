import { useQuery } from '@tanstack/react-query'
import { isHealthy } from './health'

export function App() {
  const health = useQuery({ queryKey: ['health'], queryFn: isHealthy, refetchInterval: 15_000, retry: 1 })

  let message = 'Checking the system…'
  if (health.isError) message = 'The server cannot be reached. Check that it is running.'
  else if (health.data === true) message = 'The system is running.'
  else if (health.data === false) message = 'The server is running, but it cannot use its database.'

  return (
    <main className="mx-auto max-w-prose px-4 py-16">
      <h1 className="text-3xl font-semibold">Smart Quality Management</h1>
      <p className="mt-4 text-lg" role="status">
        {message}
      </p>
    </main>
  )
}
