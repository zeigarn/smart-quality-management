import { api, data } from '../api/client'
import { t } from '../language'
import { useCan } from '../session'
import { Items } from '../ui/Items'
import { Loaded, TextLink } from '../ui/layout'
import { useProducts, useRefresh } from './queries'

export function ProductsPage() {
  const products = useProducts()
  const can = useCan()
  const refresh = useRefresh()
  return (
    <Loaded query={products}>
      {(items) => (
        <Items
          title={t.app.products}
          words={t.items.product}
          items={items}
          canEdit={can.decide}
          codeCell={(p) => (
            <TextLink row to={`/products/${p.id}`}>
              {p.code}
            </TextLink>
          )}
          onCreate={async (body) => {
            await data(api.POST('/api/products', { body }))
            await refresh()
          }}
          onUpdate={async ({ id }, body) => {
            await data(api.PUT('/api/products/{id}', { params: { path: { id } }, body }))
            await refresh()
          }}
        />
      )}
    </Loaded>
  )
}
