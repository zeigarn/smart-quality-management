import { useState, type ReactNode } from 'react'
import { Button, Form, Input, type Values } from './form'
import { DataTable, Empty, PageTitle, Panel } from './layout'

interface Item {
  id: string
  code: string
  name: string
  active: boolean
  version: number
}

/** Products and defect types: a code, a name, and whether it is in use. */
export function Items({
  title,
  singular,
  items,
  canEdit,
  codeCell,
  onCreate,
  onUpdate,
}: {
  title: string
  singular: string
  items: Item[]
  canEdit: boolean
  codeCell?: (item: Item) => ReactNode
  onCreate: (body: { code: string; name: string }) => Promise<unknown>
  onUpdate: (item: Item, body: { name: string; active: boolean; version: number }) => Promise<unknown>
}) {
  /** The id of an item, or "new". */
  const [editing, setEditing] = useState<string | null>(null)
  const item = items.find((i) => i.id === editing)
  const submit = async (values: Values) => {
    if (item) {
      await onUpdate(item, { name: values.text('name'), active: values.checked('active'), version: item.version })
    } else {
      await onCreate({ code: values.text('code'), name: values.text('name') })
    }
    setEditing(null)
  }
  return (
    <>
      <PageTitle title={title}>
        {canEdit && editing !== 'new' && <Button onClick={() => setEditing('new')}>New {singular}</Button>}
      </PageTitle>
      {editing && (
        <div className="mb-5 max-w-xl">
          <Panel key={item?.id ?? 'new'} title={item ? `Change ${item.code}` : `New ${singular}`}>
            <Form submit="Save" onSubmit={submit} onCancel={() => setEditing(null)}>
              {!item && (
                <Input label="Code" name="code" hint="Short and permanent. It cannot be changed later." autoFocus />
              )}
              <Input label="Name" name="name" defaultValue={item?.name} />
              {item && (
                <label className="flex min-h-9 items-center gap-2">
                  <input type="checkbox" name="active" defaultChecked={item.active} />
                  In use
                </label>
              )}
            </Form>
          </Panel>
        </div>
      )}
      <Panel>
        {items.length === 0 ? (
          <Empty>Nothing here yet.</Empty>
        ) : (
          <DataTable
            caption={title}
            rows={items}
            rowKey={(i) => i.id}
            columns={[
              { name: 'Code', oneLine: true, cell: codeCell ?? ((i) => i.code) },
              { name: 'Name', cell: (i) => i.name },
              { name: 'Use', cell: (i) => (i.active ? 'In use' : <span className="text-muted">Out of use</span>) },
              ...(canEdit
                ? [
                    {
                      name: 'Change',
                      action: true,
                      cell: (i: Item) => (
                        <Button look="secondary" aria-label={`Change ${i.code}`} onClick={() => setEditing(i.id)}>
                          Change
                        </Button>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        )}
      </Panel>
    </>
  )
}
