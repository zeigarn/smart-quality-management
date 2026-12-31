import { api, data } from '../api/client'
import { t } from '../language'
import { Items } from '../ui/Items'
import { Loaded } from '../ui/layout'
import { useDefectTypes, useRefresh } from './queries'

export function DefectTypesPage() {
  const types = useDefectTypes()
  const refresh = useRefresh()
  return (
    <Loaded query={types}>
      {(items) => (
        <Items
          title={t.app.defectTypes}
          words={t.items.defectType}
          items={items}
          canEdit
          onCreate={async (body) => {
            await data(api.POST('/api/defect-types', { body }))
            await refresh()
          }}
          onUpdate={async ({ id }, body) => {
            await data(api.PUT('/api/defect-types/{id}', { params: { path: { id } }, body }))
            await refresh()
          }}
        />
      )}
    </Loaded>
  )
}
