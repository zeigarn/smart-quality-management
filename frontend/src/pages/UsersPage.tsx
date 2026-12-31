import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { api, data, type Role, type Schemas } from '../api/client'
import { roles } from '../labels'
import { Button, Form, Input, options, Select } from '../ui/form'
import { DataTable, Loaded, PageTitle, Panel } from '../ui/layout'
import { useRefresh } from './queries'

type User = Schemas['UserView']

export function UsersPage() {
  const users = useQuery({ queryKey: ['users'], queryFn: () => data(api.GET('/api/users')) })
  const refresh = useRefresh()
  /** The id of an account, or "new". */
  const [editing, setEditing] = useState<string | null>(null)
  const edited = users.data?.find((u) => u.id === editing)
  const [issued, setIssued] = useState<Schemas['UserWithPassword'] | null>(null)

  async function show(result: Schemas['UserWithPassword']) {
    setIssued(result)
    setEditing(null)
    await refresh()
  }

  return (
    <>
      <PageTitle title="Accounts">
        {editing !== 'new' && <Button onClick={() => setEditing('new')}>New account</Button>}
      </PageTitle>
      {issued && (
        <div role="status" className="mb-5 max-w-xl rounded-md border-2 border-steel bg-paper p-4">
          <p>Temporary password for {issued.user.fullName}. It is shown only now:</p>
          <p className="my-2 text-2xl font-bold tracking-wide select-all">{issued.temporaryPassword}</p>
          <p className="mb-3 text-muted">Tell it to the person directly. It has to be replaced at the first sign-in.</p>
          <Button look="secondary" onClick={() => setIssued(null)}>
            Done
          </Button>
        </div>
      )}
      {editing === 'new' && (
        <div className="mb-5 max-w-xl">
          <Panel title="New account">
            <Form
              submit="Create account"
              onCancel={() => setEditing(null)}
              onSubmit={async (values) => {
                const body = {
                  email: values.text('email'),
                  fullName: values.text('fullName'),
                  role: values.text('role') as Role,
                }
                await show(await data(api.POST('/api/users', { body })))
              }}
            >
              <Input label="E-mail address" name="email" type="email" autoFocus />
              <Input label="Full name" name="fullName" />
              <Select label="Role" name="role">
                {options(roles)}
              </Select>
            </Form>
          </Panel>
        </div>
      )}
      {edited && <EditUser key={edited.id} user={edited} onClose={() => setEditing(null)} onPassword={show} />}
      <Panel>
        <Loaded query={users}>
          {(items) => (
            <DataTable
              caption="Accounts"
              rows={items}
              rowKey={(u) => u.id}
              columns={[
                { name: 'Name', cell: (u) => u.fullName },
                { name: 'E-mail address', cell: (u) => u.email },
                { name: 'Role', cell: (u) => roles[u.role] },
                { name: 'Account', cell: (u) => (u.active ? 'Active' : <span className="text-muted">Closed</span>) },
                {
                  name: 'Change',
                  action: true,
                  cell: (u) => (
                    <Button look="secondary" aria-label={`Change ${u.fullName}`} onClick={() => setEditing(u.id)}>
                      Change
                    </Button>
                  ),
                },
              ]}
            />
          )}
        </Loaded>
      </Panel>
    </>
  )
}

function EditUser({
  user,
  onClose,
  onPassword,
}: {
  user: User
  onClose: () => void
  onPassword: (result: Schemas['UserWithPassword']) => Promise<void>
}) {
  const refresh = useRefresh()
  const params = { path: { id: user.id } }
  return (
    <div className="mb-5 grid max-w-xl gap-5">
      <Panel title={`Change ${user.fullName}`}>
        <Form
          submit="Save"
          onCancel={onClose}
          onSubmit={async (values) => {
            const body = {
              fullName: values.text('fullName'),
              role: values.text('role') as Role,
              active: values.checked('active'),
              version: user.version,
            }
            await data(api.PUT('/api/users/{id}', { params, body }))
            onClose()
            await refresh()
          }}
        >
          <Input label="Full name" name="fullName" defaultValue={user.fullName} />
          <Select label="Role" name="role" defaultValue={user.role}>
            {options(roles)}
          </Select>
          <label className="flex min-h-9 items-center gap-2">
            <input type="checkbox" name="active" defaultChecked={user.active} />
            Active. A closed account is signed out at once.
          </label>
        </Form>
      </Panel>
      <Panel title="Forgotten password">
        <Form
          submit="Give a new temporary password"
          look="secondary"
          onSubmit={async () =>
            onPassword(
              await data(api.POST('/api/users/{id}/password-reset', { params, body: { version: user.version } })),
            )
          }
        >
          <p>The old password stops working, and the person is signed out everywhere.</p>
        </Form>
      </Panel>
    </div>
  )
}
