import { useState, type ReactNode } from 'react'
import { Button, Form, Input, Opened } from './form'
import { DataTable, Empty, PageTitle, Panel } from './layout'
import { Sheet } from './sheet'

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
  const edited = items.find((i) => i.id === editing)
  const close = () => setEditing(null)
  return (
    <>
      <PageTitle title={title}>
        {canEdit && <Button onClick={() => setEditing('new')}>New {singular}</Button>}
      </PageTitle>
      {editing === 'new' && (
        <Sheet title={`New ${singular}`} onClose={close}>
          <Form
            submit="Save"
            done={`${singular.replace(/^./, (first) => first.toUpperCase())} added`}
            onSubmit={async (values) => {
              await onCreate({ code: values.text('code'), name: values.text('name') })
              close()
            }}
          >
            <Input label="Code" name="code" hint="Short and permanent. It cannot be changed later." />
            <Input label="Name" name="name" />
          </Form>
        </Sheet>
      )}
      {edited && (
        <Sheet title={`Change ${edited.code}`} onClose={close}>
          <Opened record={edited}>
            {(item) => (
              <Form
                submit="Save"
                done="Changes saved"
                onSubmit={async (values) => {
                  const body = { name: values.text('name'), active: values.checked('active'), version: item.version }
                  await onUpdate(item, body)
                  close()
                }}
              >
                <Input label="Name" name="name" defaultValue={item.name} />
                <label className="flex min-h-9 items-center gap-3">
                  <input type="checkbox" name="active" defaultChecked={item.active} className="size-5" />
                  In use
                </label>
              </Form>
            )}
          </Opened>
        </Sheet>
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
                        <Button
                          look="secondary"
                          className="z-1 min-h-9!"
                          aria-label={`Change ${i.code}`}
                          onClick={() => setEditing(i.id)}
                        >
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
