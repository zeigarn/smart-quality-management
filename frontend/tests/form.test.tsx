import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { expect, it, vi } from 'vitest'
import { ApiError } from '../src/api/client'
import { Form, Input, type Values } from '../src/ui/form'

function show(children: ReactNode, client = new QueryClient()) {
  render(<QueryClientProvider client={client}>{children}</QueryClientProvider>)
  return client
}

const refuse = (error: ApiError) => vi.fn<(values: Values) => Promise<unknown>>().mockRejectedValue(error)

it('puts the message of the server at its field', async () => {
  const error = new ApiError(400, 'invalid', 'Some fields need a change.', [
    { field: 'report.quantity', message: 'must be at least 1' },
  ])
  show(
    <Form submit="Save" onSubmit={refuse(error)}>
      <Input label="Parts" name="quantity" />
      <Input label="Note" name="note" />
    </Form>,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Some fields need a change.')
  expect(screen.getByLabelText('Parts')).toBeInvalid()
  expect(screen.getByLabelText('Parts')).toHaveAccessibleDescription('must be at least 1')
  expect(screen.getByLabelText('Note')).toBeValid()
})

it('sends once, however often the button is pressed', async () => {
  let finish = () => {}
  const send = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
  show(<Form submit="Release" onSubmit={send} />)
  const button = screen.getByRole('button', { name: 'Release' })
  await userEvent.dblClick(button)
  expect(send).toHaveBeenCalledTimes(1)
  expect(button).toBeDisabled()
  finish()
  await vi.waitFor(() => expect(button).toBeEnabled())
})

it('offers to load a record again when someone else changed it, and keeps what was typed', async () => {
  const client = show(
    <Form submit="Save" onSubmit={refuse(new ApiError(409, 'stale', 'Someone else changed this record.'))}>
      <Input label="Name" name="name" />
    </Form>,
  )
  const reload = vi.spyOn(client, 'invalidateQueries')
  await userEvent.type(screen.getByLabelText('Name'), 'Marta')
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Load it again' }))
  expect(reload).toHaveBeenCalled()
  expect(screen.getByLabelText('Name')).toHaveValue('Marta')
})
