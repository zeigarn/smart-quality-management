import { useNavigate } from 'react-router'
import { api, data } from '../api/client'
import { isoDate } from '../format'
import { Form, Input, Select } from '../ui/form'
import { BackLink, Loaded, PageTitle, Panel } from '../ui/layout'
import { useProducts, useRefresh } from './queries'

export function NewLotPage() {
  const products = useProducts()
  const navigate = useNavigate()
  const refresh = useRefresh()
  return (
    <div className="max-w-xl">
      <PageTitle title="New lot" above={<BackLink to="/lots">Lots</BackLink>} />
      <Panel face>
        <Loaded query={products}>
          {(items) => (
            <Form
              submit="Record lot"
              done="Lot recorded"
              onSubmit={async (values) => {
                const body = {
                  lotNumber: values.text('lotNumber'),
                  productId: values.choice('productId'),
                  quantity: values.number('quantity'),
                  producedOn: values.date('producedOn'),
                }
                const lot = await data(api.POST('/api/lots', { body }))
                await refresh()
                await navigate(`/lots/${lot.id}`)
              }}
            >
              <Input label="Lot number" name="lotNumber" hint="As it is written on the label." autoFocus />
              <Select
                label="Product"
                name="productId"
                hint={
                  items.some((p) => p.active)
                    ? undefined
                    : 'There are no products yet. An engineer adds them on the page “Products and plans”.'
                }
              >
                {items
                  .filter((p) => p.active)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} {p.name}
                    </option>
                  ))}
              </Select>
              <Input label="Number of parts" name="quantity" inputMode="numeric" autoComplete="off" />
              <Input label="Produced on" name="producedOn" type="date" defaultValue={isoDate(new Date())} />
            </Form>
          )}
        </Loaded>
      </Panel>
    </div>
  )
}
