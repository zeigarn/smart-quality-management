import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { api, data, type Role, type Schemas } from '../api/client'
import { roles } from '../labels'
import { useMe } from '../session'
import { Button, Form, Input, Opened, options, Select } from '../ui/form'
import { DataTable, Loaded, PageTitle, Panel, TextLink } from '../ui/layout'
import { Sheet } from '../ui/sheet'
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
        <Button onClick={() => setEditing('new')}>New account</Button>
      </PageTitle>
      {issued && (
        <Sheet title="Temporary password">
          <p>For {issued.user.fullName}. It is shown only now:</p>
          <p className="my-4 rounded-xl bg-wash px-4 py-3 text-center text-2xl font-semibold tracking-wide select-all">
            {issued.temporaryPassword}
          </p>
          <p className="mb-5 text-muted">Tell it to the person directly. It has to be replaced at the first sign-in.</p>
          <Button onClick={() => setIssued(null)}>Done</Button>
        </Sheet>
      )}
      {editing === 'new' && (
        <Sheet title="New account" onClose={() => setEditing(null)}>
          <Form
            submit="Create account"
            onSubmit={async (values) => {
              const body = {
                email: values.text('email'),
                fullName: values.text('fullName'),
                role: values.choice('role') as Role,
              }
              await show(await data(api.POST('/api/users', { body })))
            }}
          >
            <Input label="E-mail address" name="email" type="email" autoComplete="off" />
            <Input label="Full name" name="fullName" autoComplete="off" />
            <Select label="Role" name="role">
              {options(roles)}
            </Select>
          </Form>
        </Sheet>
      )}
      {edited && (
        <Sheet key={edited.id} title={`Change ${edited.fullName}`} onClose={() => setEditing(null)}>
          <Opened record={edited}>
            {(user) => <EditUser user={user} onClose={() => setEditing(null)} onPassword={show} />}
          </Opened>
        </Sheet>
      )}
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
                    <Button
                      look="secondary"
                      className="min-h-9!"
                      aria-label={`Change ${u.fullName}`}
                      onClick={() => setEditing(u.id)}
                    >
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
  const me = useMe()
  const refresh = useRefresh()
  const params = { path: { id: user.id } }
  return (
    <>
      <Form
        submit="Save"
        done="Changes saved"
        onSubmit={async (values) => {
          const body = {
            fullName: values.text('fullName'),
            role: values.choice('role') as Role,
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
        <label className="flex min-h-9 items-center gap-3">
          <input type="checkbox" name="active" defaultChecked={user.active} className="size-5 shrink-0" />
          Active. A closed account is signed out at once.
        </label>
      </Form>
      <div className="mt-7 border-t border-line pt-6">
        <h3 className="mb-2 font-semibold">Forgotten password</h3>
        {user.id === me.id ? (
          <p>
            Your own password is on the page <TextLink to="/account">Password</TextLink>.
          </p>
        ) : (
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
        )}
      </div>
    </>
  )
}
