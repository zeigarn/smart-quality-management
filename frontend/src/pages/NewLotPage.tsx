import { useNavigate } from 'react-router'
import { api, data } from '../api/client'
import { isoDate } from '../format'
import { t } from '../language'
import { Form, Input, Select } from '../ui/form'
import { BackLink, Loaded, PageTitle, Panel } from '../ui/layout'
import { useProducts, useRefresh } from './queries'

export function NewLotPage() {
  const products = useProducts()
  const navigate = useNavigate()
  const refresh = useRefresh()
  return (
    <div className="max-w-xl">
      <PageTitle title={t.home.newLot} above={<BackLink to="/lots">{t.app.lots}</BackLink>} />
      <Panel face>
        <Loaded query={products}>
          {(items) => (
            <Form
              submit={t.lots.record}
              done={t.lots.recorded}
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
              <Input label={t.lots.number} name="lotNumber" hint={t.lots.numberHint} autoFocus />
              <Select
                label={t.common.product}
                name="productId"
                hint={items.some((p) => p.active) ? undefined : t.lots.noProducts}
              >
                {items
                  .filter((p) => p.active)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} {p.name}
                    </option>
                  ))}
              </Select>
              <Input label={t.lots.parts} name="quantity" inputMode="numeric" autoComplete="off" />
              <Input label={t.lots.producedOn} name="producedOn" type="date" defaultValue={isoDate(new Date())} />
            </Form>
          )}
        </Loaded>
      </Panel>
    </div>
  )
}
