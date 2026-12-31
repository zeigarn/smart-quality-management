import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useParams } from 'react-router'
import { api, data, type Schemas } from '../api/client'
import { formatLimits, formatTime, parseNumber } from '../format'
import { useCan } from '../session'
import { Button, ErrorMessage, Form, Input, mistake, Opened, Select, useSubmit, type Values } from '../ui/form'
import { BackLink, DataTable, Empty, Loaded, PageTitle, Panel } from '../ui/layout'
import { PlanTag } from '../ui/tag'
import { useRefresh } from './queries'

type Plan = Schemas['PlanView']

export function ProductPage() {
  const id = useParams().id ?? ''
  const params = { path: { id } }
  const can = useCan()
  const refresh = useRefresh()
  const { error, pending, run } = useSubmit()
  const product = useQuery({
    queryKey: ['products', id],
    queryFn: () => data(api.GET('/api/products/{id}', { params })),
  })
  const plans = useQuery({
    queryKey: ['products', id, 'plans'],
    queryFn: () => data(api.GET('/api/products/{id}/plans', { params })),
  })
  const create = () =>
    run(async () => {
      await data(api.POST('/api/products/{id}/plans', { params }))
      await refresh()
    })
  return (
    <Loaded query={product}>
      {(p) => (
        <>
          <PageTitle title={`${p.code} ${p.name}`} above={<BackLink to="/products">Products and plans</BackLink>}>
            {can.decide && p.active && plans.isSuccess && !plans.data.some((plan) => plan.status === 'DRAFT') && (
              <Button onClick={() => void create()} disabled={pending}>
                {plans.data.length === 0 ? 'Create inspection plan' : 'New revision'}
              </Button>
            )}
          </PageTitle>
          <ErrorMessage error={error} />
          <Loaded query={plans}>
            {(items) =>
              items.length === 0 ? (
                <Panel>
                  <Empty>This product has no inspection plan yet, so its lots cannot be inspected.</Empty>
                </Panel>
              ) : (
                <div className="grid gap-9">
                  {items.map((plan) => (
                    <PlanPanel key={plan.id} plan={plan} />
                  ))}
                </div>
              )
            }
          </Loaded>
        </>
      )}
    </Loaded>
  )
}

function PlanPanel({ plan }: { plan: Plan }) {
  const can = useCan()
  const refresh = useRefresh()
  const [editing, setEditing] = useState(plan.status === 'DRAFT' && plan.characteristics.length === 0)
  const draft = plan.status === 'DRAFT'
  const params = { path: { id: plan.id } }
  return (
    <Panel title={`Revision ${plan.revision}`} side={<PlanTag status={plan.status} />}>
      {plan.releasedAt && <p className="mb-2 pt-3.5 text-muted">Released {formatTime(plan.releasedAt)}</p>}
      {draft && can.decide && editing ? (
        <Opened record={plan}>{(opened) => <PlanEditor plan={opened} onDone={() => setEditing(false)} />}</Opened>
      ) : (
        <>
          {plan.characteristics.length === 0 ? (
            <Empty>No characteristics yet.</Empty>
          ) : (
            <DataTable
              caption={`Characteristics of revision ${plan.revision}`}
              rows={plan.characteristics}
              rowKey={(c) => c.id}
              columns={[
                { name: 'Characteristic', cell: (c) => c.name },
                { name: 'Accepted', cell: formatLimits },
                { name: 'Samples', number: true, cell: (c) => c.sampleSize },
              ]}
            />
          )}
          {draft && can.decide && (
            <div className="mt-4 grid gap-4 border-t border-line pt-4">
              <div>
                <Button look="secondary" onClick={() => setEditing(true)}>
                  Change draft
                </Button>
              </div>
              {can.approve ? (
                <Form
                  submit="Release plan"
                  done="Plan released"
                  onSubmit={async () => {
                    await data(api.POST('/api/plans/{id}/release', { params, body: { version: plan.version } }))
                    await refresh()
                  }}
                >
                  <p>New inspections then use this revision. A released plan can no longer be changed.</p>
                </Form>
              ) : (
                <p className="text-muted">A manager releases the plan.</p>
              )}
            </div>
          )}
        </>
      )}
    </Panel>
  )
}

/** One line of the editor. The key stays the same while lines are added and removed around it. */
interface Line {
  key: number
  kind: 'NUMERIC' | 'ATTRIBUTE'
  start?: Schemas['CharacteristicDetails']
}

/** An empty field means "no limit". Anything else that is not a number is a mistake of the person. */
function limit(values: Values, index: number, name: 'lowerLimit' | 'upperLimit') {
  const field = `characteristics[${index}].${name}`
  const text = values.text(field)
  if (text.trim() === '') return null
  const number = parseNumber(text)
  if (number === null) throw mistake(field, 'Enter a number, such as 19.98.')
  return number
}

function PlanEditor({ plan, onDone }: { plan: Plan; onDone: () => void }) {
  const refresh = useRefresh()
  const [lines, setLines] = useState<Line[]>(() =>
    plan.characteristics.length > 0
      ? plan.characteristics.map((c, key) => ({ key, kind: c.kind, start: c }))
      : [{ key: 0, kind: 'NUMERIC' }],
  )
  const [nextKey, setNextKey] = useState(lines.length)
  return (
    <Form
      submit="Save draft"
      done="Draft saved"
      onCancel={plan.characteristics.length > 0 ? onDone : undefined}
      onSubmit={async (values) => {
        const characteristics = lines.map(({ kind }, i) => {
          const numeric = kind === 'NUMERIC'
          return {
            name: values.text(`characteristics[${i}].name`),
            kind,
            unit: numeric ? values.text(`characteristics[${i}].unit`) : null,
            lowerLimit: numeric ? limit(values, i, 'lowerLimit') : null,
            upperLimit: numeric ? limit(values, i, 'upperLimit') : null,
            sampleSize: values.number(`characteristics[${i}].sampleSize`),
          }
        })
        await data(
          api.PUT('/api/plans/{id}', {
            params: { path: { id: plan.id } },
            body: { characteristics, version: plan.version },
          }),
        )
        await refresh()
        onDone()
      }}
    >
      {lines.map((line, i) => {
        const name = (field: string) => `characteristics[${i}].${field}`
        return (
          <fieldset key={line.key} className="rounded-2xl bg-paper p-4 shadow-surface">
            <legend className="float-left mb-3 w-full font-semibold">Characteristic {i + 1}</legend>
            <div className="clear-both grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2">
                <Input label="Name" name={name('name')} defaultValue={line.start?.name} />
              </div>
              <Select
                label="How is it checked?"
                name={name('kind')}
                value={line.kind}
                onChange={(e) =>
                  setLines((old) =>
                    old.map((l) => (l.key === line.key ? { ...l, kind: e.target.value as Line['kind'] } : l)),
                  )
                }
              >
                <option value="NUMERIC">Measured value</option>
                <option value="ATTRIBUTE">Yes or no</option>
              </Select>
              <Input
                label="Samples"
                name={name('sampleSize')}
                inputMode="numeric"
                autoComplete="off"
                defaultValue={line.start?.sampleSize ?? 5}
              />
              {line.kind === 'NUMERIC' && (
                <>
                  <Input
                    label="Lower limit"
                    name={name('lowerLimit')}
                    inputMode="decimal"
                    defaultValue={line.start?.lowerLimit ?? ''}
                  />
                  <Input
                    label="Upper limit"
                    name={name('upperLimit')}
                    inputMode="decimal"
                    defaultValue={line.start?.upperLimit ?? ''}
                  />
                  <Input label="Unit" name={name('unit')} defaultValue={line.start?.unit ?? 'mm'} />
                </>
              )}
              <div className="flex items-end">
                <Button
                  look="secondary"
                  aria-label={`Remove characteristic ${i + 1}`}
                  onClick={() => setLines((old) => old.filter((l) => l.key !== line.key))}
                >
                  Remove
                </Button>
              </div>
            </div>
          </fieldset>
        )
      })}
      <div>
        <Button
          look="secondary"
          onClick={() => {
            setLines((old) => [...old, { key: nextKey, kind: 'NUMERIC' }])
            setNextKey((k) => k + 1)
          }}
        >
          Add characteristic
        </Button>
      </div>
    </Form>
  )
}
