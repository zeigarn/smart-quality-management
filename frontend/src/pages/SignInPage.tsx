import { useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { api, data } from '../api/client'
import { switchPerson, useSignOut, type Me } from '../session'
import { Button, Form, Input } from '../ui/form'
import { PageTitle } from '../ui/layout'

function Card({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center px-4 py-10">
      <div className="rounded-md border border-line bg-paper p-6 sm:p-8">
        <p className="mb-6 flex items-center gap-2.5 leading-tight font-bold">
          <img src="/favicon.svg" alt="" className="size-8" />
          Smart Quality Management
        </p>
        {children}
      </div>
    </main>
  )
}

export function SignInPage() {
  const client = useQueryClient()
  return (
    <Card>
      <PageTitle title="Sign in" />
      <Form
        submit="Sign in"
        onSubmit={async (values) => {
          const body = { email: values.text('email'), password: values.text('password') }
          switchPerson(client, await data(api.POST('/api/session', { body })))
        }}
      >
        <Input label="E-mail address" name="email" type="email" autoComplete="username" autoFocus />
        <Input label="Password" name="password" type="password" autoComplete="current-password" />
      </Form>
      <p className="mt-5 text-sm text-muted">Forgot your password? Your administrator can give you a new one.</p>
    </Card>
  )
}

export function PasswordForm({ onDone, submit }: { onDone: (me: Me) => void; submit: string }) {
  return (
    <Form
      submit={submit}
      onSubmit={async (values) => {
        const body = { currentPassword: values.text('currentPassword'), newPassword: values.text('newPassword') }
        onDone(await data(api.PUT('/api/me/password', { body })))
      }}
    >
      <Input label="Current password" name="currentPassword" type="password" autoComplete="current-password" />
      <Input
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        hint="At least 12 characters. Several words in a row are easy to remember."
      />
    </Form>
  )
}

export function FirstPasswordPage({ me }: { me: Me }) {
  const client = useQueryClient()
  const signOut = useSignOut()
  return (
    <Card>
      <PageTitle title="Choose your password" />
      <p className="mb-4">
        Welcome, {me.fullName}. Your current password is temporary, so replace it before you start.
      </p>
      <PasswordForm submit="Save password" onDone={(changed) => client.setQueryData(['me'], changed)} />
      <div className="mt-3">
        <Button look="secondary" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
    </Card>
  )
}
