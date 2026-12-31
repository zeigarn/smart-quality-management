import { useState } from 'react'
import { useMe } from '../session'
import { PageTitle, Panel } from '../ui/layout'
import { PasswordForm } from './SignInPage'

export function AccountPage() {
  const me = useMe()
  const [saved, setSaved] = useState(0)
  return (
    <div className="max-w-xl">
      <PageTitle title="Password" above={me.email} />
      <Panel>
        <PasswordForm key={saved} submit="Change password" onDone={() => setSaved((n) => n + 1)} />
        <p role="status" className="mt-3 text-go">
          {saved > 0 && 'Your password is changed. You are signed out on all other devices.'}
        </p>
      </Panel>
    </div>
  )
}
