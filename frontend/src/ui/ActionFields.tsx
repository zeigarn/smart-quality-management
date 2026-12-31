import { usePeople } from '../pages/queries'
import { useMe } from '../session'
import { Input, Select } from './form'

/** What a new corrective action needs, with and without a nonconformity behind it. */
export function ActionFields() {
  const me = useMe()
  const people = usePeople()
  return (
    <>
      <Input label="Title" name="title" hint="What should not happen again?" />
      <Select
        label="Owner"
        name="ownerId"
        key={people.isSuccess ? 'ready' : 'loading'}
        defaultValue={me.id}
        hint={
          people.isError
            ? 'The list could not be loaded. Close this and try again.'
            : 'Someone else verifies the result.'
        }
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
