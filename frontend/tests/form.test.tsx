import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { expect, it, vi } from 'vitest'
import { ApiError } from '../src/api/client'
import { Form, Input, Opened, Select, type Values } from '../src/ui/form'

function show(children: ReactNode, client = new QueryClient()) {
  render(<QueryClientProvider client={client}>{children}</QueryClientProvider>)
  return client
}

const refuse = (error: ApiError) => vi.fn<(values: Values) => Promise<unknown>>().mockRejectedValue(error)

it('puts the message of the server at its field', async () => {
  const error = new ApiError(400, 'invalid', 'Some fields need a change.', [
    { field: 'report.quantity', message: 'Enter 1 or more.' },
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
  expect(screen.getByLabelText('Parts')).toHaveAccessibleDescription('Enter 1 or more.')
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

it('saves nothing old over something new', async () => {
  const user = userEvent.setup()
  const save = vi.fn<(version: number, name: string) => void>()
  const record = (version: number, name: string) => ({ version, name })
  const client = new QueryClient()
  const page = (current: { version: number; name: string }) => (
    <QueryClientProvider client={client}>
      <Opened record={current}>
        {(opened) => (
          <Form
            submit="Save"
            onSubmit={(values) => {
              save(opened.version, values.text('name'))
              return opened.version < current.version
                ? Promise.reject(new ApiError(409, 'stale', 'Changed'))
                : Promise.resolve()
            }}
          >
            <Input label="Name" name="name" defaultValue={opened.name} />
          </Form>
        )}
      </Opened>
    </QueryClientProvider>
  )
  const { rerender } = render(page(record(1, 'Old')))
  // Someone else changes the record, and the page loads it in the background.
  rerender(page(record(2, 'New')))
  expect(screen.getByLabelText('Name')).toHaveValue('Old')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(save).toHaveBeenLastCalledWith(1, 'Old')
  await user.click(await screen.findByRole('button', { name: 'Load it again' }))
  await vi.waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('New'))
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(save).toHaveBeenLastCalledWith(2, 'New')
})

it('finds an empty list and a doubtful number before the server is asked', async () => {
  const send = vi.fn((values: Values) => Promise.resolve([values.choice('type'), values.number('parts')]))
  show(
    <Form submit="Send" onSubmit={send}>
      <Select label="Type" name="type" />
    </Form>,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Send' }))
  await vi.waitFor(() => expect(screen.getByLabelText('Type')).toHaveAccessibleDescription(/Choose one from the list/))

  cleanup()
  show(
    <Form
      submit="Send"
      onSubmit={(values) => {
        expect(values.number('parts')).toBe(0)
        const refusal = [{ field: 'note', message: 'Fill in this field.' }]
        return Promise.reject(new ApiError(400, 'invalid', 'Some fields need to be corrected.', refusal))
      }}
    >
      <Input label="Parts" name="parts" />
      <Input label="Note" name="note" />
    </Form>,
  )
  for (const text of ['1.000', '2,5', '', '-1']) {
    await userEvent.clear(screen.getByLabelText('Parts'))
    if (text) await userEvent.type(screen.getByLabelText('Parts'), text)
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    await vi.waitFor(() => expect(screen.getByLabelText('Parts')).toBeInvalid())
    expect(screen.getByLabelText('Note')).toBeInvalid()
  }
})

it('goes to the first mistake even if the browser draws before the messages are there', async () => {
  vi.stubGlobal('requestAnimationFrame', (draw: FrameRequestCallback) => {
    draw(0)
    return 0
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Form
        submit="Send"
        onSubmit={() =>
          Promise.reject(
            new ApiError(400, 'invalid', 'Correct it.', [{ field: 'note', message: 'Fill in this field.' }]),
          )
        }
      >
        <Input label="Parts" name="parts" />
        <Input label="Note" name="note" />
      </Form>
    </QueryClientProvider>,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Send' }))
  await vi.waitFor(() => expect(screen.getByLabelText('Note')).toHaveFocus())
  vi.unstubAllGlobals()
})
