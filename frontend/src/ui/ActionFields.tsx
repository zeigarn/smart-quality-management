import { t } from '../language'
import { usePeople } from '../pages/queries'
import { useMe } from '../session'
import { Input, Select } from './form'

/** What a new corrective action needs, with and without a nonconformity behind it. */
export function ActionFields() {
  const me = useMe()
  const people = usePeople()
  return (
    <>
      <Input label={t.common.title} name="title" hint={t.actions.titleHint} />
      <Select
        label={t.common.owner}
        name="ownerId"
        key={people.isSuccess ? 'ready' : 'loading'}
        defaultValue={me.id}
        hint={people.isError ? t.common.listFailed : t.actions.ownerHint}
      >
        {people.data
          ?.filter((p) => p.role !== 'OPERATOR')
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.fullName}
            </option>
          ))}
      </Select>
    </>
  )
}
