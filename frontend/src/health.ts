export async function isHealthy(): Promise<boolean> {
  const response = await fetch('/actuator/health')
  // The server answers 503 with a JSON body when, for example, the database is unreachable.
  if (response.status !== 200 && response.status !== 503) {
    throw new Error(`Unexpected answer: ${response.status}`)
  }
  const body = (await response.json()) as { status?: string }
  return body.status === 'UP'
}
