import { useState, type ReactNode } from 'react'
import { t } from '../language'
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
  words,
  items,
  canEdit,
  codeCell,
  onCreate,
  onUpdate,
}: {
  title: string
  words: { create: string; added: string }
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
        {canEdit && <Button onClick={() => setEditing('new')}>{words.create}</Button>}
      </PageTitle>
      {editing === 'new' && (
        <Sheet title={words.create} onClose={close}>
          <Form
            submit={t.common.save}
            done={words.added}
            onSubmit={async (values) => {
              await onCreate({ code: values.text('code'), name: values.text('name') })
              close()
            }}
          >
            <Input label={t.common.code} name="code" hint={t.items.codeHint} />
            <Input label={t.common.name} name="name" />
          </Form>
        </Sheet>
      )}
      {edited && (
        <Sheet title={t.common.changeNamed(edited.code)} onClose={close}>
          <Opened record={edited}>
            {(item) => (
              <Form
                submit={t.common.save}
                done={t.common.changesSaved}
                onSubmit={async (values) => {
                  const body = { name: values.text('name'), active: values.checked('active'), version: item.version }
                  await onUpdate(item, body)
                  close()
                }}
              >
                <Input label={t.common.name} name="name" defaultValue={item.name} />
                <label className="flex min-h-9 items-center gap-3">
                  <input type="checkbox" name="active" defaultChecked={item.active} className="size-5" />
                  {t.items.inUse}
                </label>
              </Form>
            )}
          </Opened>
        </Sheet>
      )}
      <Panel>
        {items.length === 0 ? (
          <Empty>{t.items.none}</Empty>
        ) : (
          <DataTable
            caption={title}
            rows={items}
            rowKey={(i) => i.id}
            columns={[
              { name: t.common.code, oneLine: true, cell: codeCell ?? ((i) => i.code) },
              { name: t.common.name, cell: (i) => i.name },
              {
                name: t.items.use,
                cell: (i) => (i.active ? t.items.inUse : <span className="text-muted">{t.items.outOfUse}</span>),
              },
              ...(canEdit
                ? [
                    {
                      name: t.common.change,
                      action: true,
                      cell: (i: Item) => (
                        <Button
                          look="secondary"
                          className="z-1 min-h-9!"
                          aria-label={t.common.changeNamed(i.code)}
                          onClick={() => setEditing(i.id)}
                        >
                          {t.common.change}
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
