import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useParams } from 'react-router'
import { api, data, type Schemas } from '../api/client'
import { formatDate, formatTime, isoDate } from '../format'
import { caNumber, ncNumber } from '../labels'
import { useCan, useMe } from '../session'
import { Button, Form, Input, Select, TextArea } from '../ui/form'
import { History } from '../ui/History'
import { DataTable, Empty, Facts, Loaded, PageTitle, Panel, TextLink } from '../ui/layout'
import { ActionTag, NonconformityTag } from '../ui/tag'
import { usePeople, useRefresh } from './queries'

type Action = Schemas['ActionView']

export function ActionPage() {
  const id = useParams().id ?? ''
  const action = useQuery({
    queryKey: ['actions', id],
    queryFn: () => data(api.GET('/api/corrective-actions/{id}', { params: { path: { id } } })),
  })
  return (
    <Loaded query={action}>
      {(a) => (
        <>
          <PageTitle
            title={`${caNumber(a.number)} ${a.title}`}
            above={<TextLink to="/corrective-actions">Corrective actions</TextLink>}
          >
            <ActionTag status={a.status} large />
          </PageTitle>
          <div className="grid items-start gap-5 lg:grid-cols-[1fr_20rem]">
            <div className="grid min-w-0 gap-5">
              <RootCause a={a} />
              <Tasks a={a} />
              {(a.status === 'VERIFICATION' || a.verificationNote) && <Verification key={a.version} a={a} />}
              <Linked actionId={a.id} />
            </div>
            <div className="grid min-w-0 gap-5">
              <Panel title="About this action">
                <Facts
                  items={[
                    ['Owner', a.ownerName],
                    ['Opened', `${formatTime(a.openedAt)} by ${a.openedByName}`],
                    ['Verified', a.verifiedAt && `${formatTime(a.verifiedAt)} by ${a.verifiedByName}`],
                  ]}
                />
              </Panel>
              <History entityId={a.id} />
            </div>
          </div>
        </>
      )}
    </Loaded>
  )
}

const canPlan = (a: Action) => a.status === 'ANALYSIS' || a.status === 'IN_PROGRESS'

function RootCause({ a }: { a: Action }) {
  const can = useCan()
  const refresh = useRefresh()
  const [editing, setEditing] = useState(false)
  const editable = can.decide && canPlan(a)
  const showForm = editable && (editing || !a.rootCause)
  return (
    <Panel
      title="Cause"
      side={
        editable &&
        !showForm && (
          <Button look="secondary" onClick={() => setEditing(true)}>
            Change
          </Button>
        )
      }
    >
      {showForm ? (
        <Form
          submit="Save cause"
          onCancel={a.rootCause ? () => setEditing(false) : undefined}
          onSubmit={async (values) => {
            await data(
              api.PUT('/api/corrective-actions/{id}/root-cause', {
                params: { path: { id: a.id } },
                body: { rootCause: values.text('rootCause'), version: a.version },
              }),
            )
            setEditing(false)
            await refresh()
          }}
        >
          <TextArea
            label="Why did the defect happen?"
            name="rootCause"
            defaultValue={a.rootCause ?? ''}
            hint="Ask “why” until the answer is something you can change."
          />
        </Form>
      ) : a.rootCause ? (
        <p className="max-w-prose break-words whitespace-pre-line">{a.rootCause}</p>
      ) : (
        <Empty>The cause is not known yet.</Empty>
      )}
    </Panel>
  )
}

function Tasks({ a }: { a: Action }) {
  const can = useCan()
  const [adding, setAdding] = useState(false)
  const people = usePeople(can.decide)
  const refresh = useRefresh()
  const editable = can.decide && canPlan(a)
  return (
    <Panel
      title="Tasks"
      side={
        editable &&
        !adding && (
          <Button look="secondary" onClick={() => setAdding(true)}>
            Add task
          </Button>
        )
      }
    >
      {adding && editable && (
        <div className="mb-4 border-b border-line pb-4">
          <Form
            submit="Add task"
            onCancel={() => setAdding(false)}
            onSubmit={async (values) => {
              const body = {
                description: values.text('description'),
                assigneeId: values.text('assigneeId'),
                dueOn: values.text('dueOn'),
                version: a.version,
              }
              await data(api.POST('/api/corrective-actions/{id}/tasks', { params: { path: { id: a.id } }, body }))
              setAdding(false)
              await refresh()
            }}
          >
            <TextArea label="What has to be done?" name="description" />
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="By whom?" name="assigneeId">
                {people.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName}
                  </option>
                ))}
              </Select>
              <Input label="Until when?" name="dueOn" type="date" min={isoDate(new Date())} />
            </div>
          </Form>
        </div>
      )}
      {a.tasks.length === 0 ? (
        <Empty>No tasks yet. The work starts when the cause and a first task are recorded.</Empty>
      ) : (
        <ul className="divide-y divide-line">
          {a.tasks.map((task) => (
            <Task key={task.id} task={task} />
          ))}
        </ul>
      )}
    </Panel>
  )
}

function Task({ task }: { task: Schemas['TaskView'] }) {
  const me = useMe()
  const refresh = useRefresh()
  const [completing, setCompleting] = useState(false)
  const mine = task.assigneeId === me.id || me.role === 'MANAGER'
  return (
    <li className="grid gap-2 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium break-words">{task.description}</p>
          <p className="text-sm text-muted">
            {task.completedAt ? (
              <>
                Completed {formatTime(task.completedAt)} by {task.completedByName}
              </>
            ) : (
              <>
                {task.assigneeName},{' '}
                <span className={task.overdue ? 'font-semibold text-stop' : ''}>
                  {task.overdue ? 'overdue since' : 'due on'} {formatDate(task.dueOn)}
                </span>
              </>
            )}
          </p>
          {task.completionNote && <p className="mt-1 break-words whitespace-pre-line">{task.completionNote}</p>}
        </div>
        {!task.completedAt && mine && task.actionStatus === 'IN_PROGRESS' && !completing && (
          <Button look="secondary" onClick={() => setCompleting(true)}>
            Complete
          </Button>
        )}
      </div>
      {completing && (
        <Form
          submit="Complete task"
          onCancel={() => setCompleting(false)}
          onSubmit={async (values) => {
            const body = { note: values.text('note') || null }
            await data(api.POST('/api/tasks/{id}/complete', { params: { path: { id: task.id } }, body }))
            await refresh()
          }}
        >
          <TextArea label="What was done? (optional)" name="note" />
        </Form>
      )}
    </li>
  )
}

function Verification({ a }: { a: Action }) {
  const me = useMe()
  const can = useCan()
  const refresh = useRefresh()
  const [effective, setEffective] = useState(true)
  const waiting = a.status === 'VERIFICATION'
  return (
    <Panel title="Verification">
      {a.verificationNote && (
        <div className="mb-3">
          <p className="font-medium">{a.status === 'CLOSED' ? 'Effective' : 'The last verification: not effective'}</p>
          <p className="max-w-prose break-words whitespace-pre-line">{a.verificationNote}</p>
        </div>
      )}
      {waiting && !can.decide && <p className="text-muted">An engineer or a manager verifies the result.</p>}
      {waiting && can.decide && a.ownerId === me.id && (
        <p className="text-muted">You own this action, so someone else has to verify it.</p>
      )}
      {waiting && can.decide && a.ownerId !== me.id && (
        <Form
          submit={effective ? 'Close corrective action' : 'Continue the work'}
          onSubmit={async (values) => {
            await data(
              api.POST('/api/corrective-actions/{id}/verification', {
                params: { path: { id: a.id } },
                body: { effective, note: values.text('note'), version: a.version },
              }),
            )
            await refresh()
          }}
        >
          <fieldset>
            <legend className="mb-1 font-medium">Did the tasks solve the problem?</legend>
            <label className="flex min-h-9 items-center gap-2">
              <input type="radio" name="effective" checked={effective} onChange={() => setEffective(true)} />
              Yes, the defect did not come back
            </label>
            <label className="flex min-h-9 items-center gap-2">
              <input type="radio" name="effective" checked={!effective} onChange={() => setEffective(false)} />
              No, more has to be done
            </label>
          </fieldset>
          <TextArea label="How do you know?" name="note" />
        </Form>
      )}
    </Panel>
  )
}

function Linked({ actionId }: { actionId: string }) {
  const linked = useQuery({
    queryKey: ['nonconformities', { actionId }],
    queryFn: () => data(api.GET('/api/nonconformities', { params: { query: { correctiveActionId: actionId } } })),
  })
  return (
    <Panel title="Nonconformities behind it">
      <Loaded query={linked}>
        {(page) =>
          page.items.length === 0 ? (
            <Empty>None. Link one from its own page.</Empty>
          ) : (
            <DataTable
              caption="Linked nonconformities"
              rows={page.items}
              rowKey={(n) => n.id}
              columns={[
                {
                  name: 'Number',
                  oneLine: true,
                  cell: (n) => <TextLink to={`/nonconformities/${n.id}`}>{ncNumber(n.number)}</TextLink>,
                },
                { name: 'Lot', oneLine: true, cell: (n) => <TextLink to={`/lots/${n.lotId}`}>{n.lotNumber}</TextLink> },
                { name: 'Defect', cell: (n) => n.defectTypeName },
                { name: 'Status', cell: (n) => <NonconformityTag status={n.status} /> },
              ]}
            />
          )
        }
      </Loaded>
    </Panel>
  )
}
