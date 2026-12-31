import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { api, data, type Role, type Schemas } from '../api/client'
import { t } from '../language'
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
      <PageTitle title={t.app.accounts}>
        <Button onClick={() => setEditing('new')}>{t.users.new}</Button>
      </PageTitle>
      {issued && (
        <Sheet title={t.users.temporary}>
          <p>{t.users.shownOnce(issued.user.fullName)}</p>
          <p className="my-4 rounded-xl bg-wash px-4 py-3 text-center text-2xl font-semibold tracking-wide select-all">
            {issued.temporaryPassword}
          </p>
          <p className="mb-5 text-muted">{t.users.tell}</p>
          <Button onClick={() => setIssued(null)}>{t.users.done}</Button>
        </Sheet>
      )}
      {editing === 'new' && (
        <Sheet title={t.users.new} onClose={() => setEditing(null)}>
          <Form
            submit={t.users.create}
            onSubmit={async (values) => {
              const body = {
                email: values.text('email'),
                fullName: values.text('fullName'),
                role: values.choice('role') as Role,
              }
              await show(await data(api.POST('/api/users', { body })))
            }}
          >
            <Input label={t.signIn.email} name="email" type="email" autoComplete="off" />
            <Input label={t.users.fullName} name="fullName" autoComplete="off" />
            <Select label={t.users.role} name="role">
              {options(t.roles)}
            </Select>
          </Form>
        </Sheet>
      )}
      {edited && (
        <Sheet key={edited.id} title={t.common.changeNamed(edited.fullName)} onClose={() => setEditing(null)}>
          <Opened record={edited}>
            {(user) => <EditUser user={user} onClose={() => setEditing(null)} onPassword={show} />}
          </Opened>
        </Sheet>
      )}
      <Panel>
        <Loaded query={users}>
          {(items) => (
            <DataTable
              caption={t.app.accounts}
              rows={items}
              rowKey={(u) => u.id}
              columns={[
                { name: t.common.name, cell: (u) => u.fullName },
                { name: t.signIn.email, cell: (u) => u.email },
                { name: t.users.role, cell: (u) => t.roles[u.role] },
                {
                  name: t.users.account,
                  cell: (u) => (u.active ? t.users.active : <span className="text-muted">{t.users.closed}</span>),
                },
                {
                  name: t.common.change,
                  action: true,
                  cell: (u) => (
                    <Button
                      look="secondary"
                      className="min-h-9!"
                      aria-label={t.common.changeNamed(u.fullName)}
                      onClick={() => setEditing(u.id)}
                    >
                      {t.common.change}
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
        submit={t.common.save}
        done={t.common.changesSaved}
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
        <Input label={t.users.fullName} name="fullName" defaultValue={user.fullName} />
        <Select label={t.users.role} name="role" defaultValue={user.role}>
          {options(t.roles)}
        </Select>
        <label className="flex min-h-9 items-center gap-3">
          <input type="checkbox" name="active" defaultChecked={user.active} className="size-5 shrink-0" />
          {t.users.activeHint}
        </label>
      </Form>
      <div className="mt-7 border-t border-line pt-6">
        <h3 className="mb-2 font-semibold">{t.users.forgotten}</h3>
        {user.id === me.id ? (
          <p>
            {t.users.own((text) => (
              <TextLink to="/account">{text}</TextLink>
            ))}
          </p>
        ) : (
          <Form
            submit={t.users.giveNew}
            look="secondary"
            onSubmit={async () =>
              onPassword(
                await data(api.POST('/api/users/{id}/password-reset', { params, body: { version: user.version } })),
              )
            }
          >
            <p>{t.users.giveNewText}</p>
          </Form>
        )}
      </div>
    </>
  )
}
