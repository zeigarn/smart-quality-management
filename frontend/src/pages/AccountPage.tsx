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
      <Panel face>
        <PasswordForm
          key={saved}
          submit="Change password"
          done="Password changed, other devices signed out"
          onDone={() => setSaved((n) => n + 1)}
        />
      </Panel>
    </div>
  )
}
