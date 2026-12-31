import { useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { api, data } from '../api/client'
import { t } from '../language'
import { signOut, switchPerson, type Me } from '../session'
import { Button, ErrorMessage, Form, Input, useSubmit } from '../ui/form'
import { SignRuler } from '../ui/gauge'
import { Sign } from '../ui/icons'
import { LanguageButton } from '../ui/LanguageButton'
import { PageTitle } from '../ui/layout'
import { Sheet } from '../ui/sheet'

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-rows-[1fr_auto]">
      <main className="mx-auto w-full max-w-sm self-center px-5 py-10">
        <p className="mb-9 flex items-center gap-2.5 text-lg font-semibold">
          <Sign className="size-8" />
          Smart Quality Management
        </p>
        {children}
        <div className="mt-4">
          <LanguageButton />
        </div>
      </main>
      <SignRuler />
    </div>
  )
}

export function SignInPage() {
  return (
    <Frame>
      <PageTitle title={t.signIn.title} />
      <SignInForm />
      <p className="mt-6 text-sm text-muted">{t.signIn.forgot}</p>
    </Frame>
  )
}

function SignInForm({ last }: { last?: Me }) {
  const client = useQueryClient()
  return (
    <Form
      submit={t.signIn.title}
      onSubmit={async (values) => {
        const body = { email: values.text('email'), password: values.text('password') }
        const me = await data(api.POST('/api/session', { body }))
        if (me.id !== last?.id) return switchPerson(client, me)
        client.setQueryData(['me'], me)
        await client.invalidateQueries()
      }}
    >
      <Input
        label={t.signIn.email}
        name="email"
        type="email"
        autoComplete="username"
        defaultValue={last?.email}
        autoFocus
      />
      <Input
        label={t.app.password}
        name="password"
        type="password"
        autoComplete="current-password"
        data-first={last ? true : undefined}
      />
    </Form>
  )
}

/** The session ended while somebody was working. The page stays as it is behind this, with everything typed so far. */
export function SignInAgain({ last }: { last: Me }) {
  return (
    <Sheet title={t.signIn.again} isPrivate>
      <p className="mb-5 text-muted">{t.signIn.againText}</p>
      <SignInForm last={last} />
    </Sheet>
  )
}

export function PasswordForm({ onDone, submit, done }: { onDone: (me: Me) => void; submit: string; done?: string }) {
  return (
    <Form
      submit={submit}
      done={done}
      onSubmit={async (values) => {
        const body = { currentPassword: values.text('currentPassword'), newPassword: values.text('newPassword') }
        onDone(await data(api.PUT('/api/me/password', { body })))
      }}
    >
      <Input label={t.signIn.current} name="currentPassword" type="password" autoComplete="current-password" />
      <Input
        label={t.signIn.new}
        name="newPassword"
        type="password"
        autoComplete="new-password"
        hint={t.signIn.newHint}
      />
    </Form>
  )
}

export function FirstPasswordPage({ me }: { me: Me }) {
  const client = useQueryClient()
  const { error, run } = useSubmit()
  return (
    <Frame>
      <PageTitle title={t.signIn.first} />
      <p className="mb-6">{t.signIn.welcome(me.fullName)}</p>
      <PasswordForm submit={t.signIn.save} onDone={(changed) => client.setQueryData(['me'], changed)} />
      <div className="mt-3 grid gap-3">
        <Button look="secondary" className="justify-self-start" onClick={() => void run(signOut)}>
          {t.app.signOut}
        </Button>
        <ErrorMessage error={error} />
      </div>
    </Frame>
  )
}
