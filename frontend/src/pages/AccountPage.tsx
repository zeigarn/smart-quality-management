import { useState } from 'react'
import { t } from '../language'
import { useMe } from '../session'
import { PageTitle, Panel } from '../ui/layout'
import { PasswordForm } from './SignInPage'

export function AccountPage() {
  const me = useMe()
  const [saved, setSaved] = useState(0)
  return (
    <div className="max-w-xl">
      <PageTitle title={t.app.password} above={me.email} />
      <Panel face>
        <PasswordForm
          key={saved}
          submit={t.signIn.change}
          done={t.signIn.changed}
          onDone={() => setSaved((n) => n + 1)}
        />
      </Panel>
    </div>
  )
}
