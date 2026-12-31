import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useParams } from 'react-router'
import { api, data, everything, type Schemas } from '../api/client'
import { formatDate, formatTime, isoDate } from '../format'
import { caNumber, ncNumber } from '../labels'
import { useCan, useMe } from '../session'
import { Button, Form, Input, Opened, Select, TextArea } from '../ui/form'
import { History } from '../ui/History'
import { Icon } from '../ui/icons'
import { BackLink, DataTable, Empty, Facts, Loaded, PageTitle, Panel, Signed, TextLink } from '../ui/layout'
import { Sheet } from '../ui/sheet'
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
            above={<BackLink to="/corrective-actions">Corrective actions</BackLink>}
          >
            <ActionTag status={a.status} large />
          </PageTitle>
          <div className="grid items-start gap-9 lg:grid-cols-[1fr_17rem] lg:gap-x-10">
            <div className="grid min-w-0 gap-9">
              <RootCause a={a} />
              <Tasks a={a} />
              {(a.status === 'VERIFICATION' || a.verificationNote) && <Verification key={a.version} a={a} />}
              <Linked actionId={a.id} />
            </div>
            <div className="grid min-w-0 gap-9">
              <Panel title="About this action" plain>
                <Facts
                  items={[
                    ['Owner', a.ownerName],
                    ['Opened', <Signed at={a.openedAt} by={a.openedByName} />],
                    ['Verified', a.verifiedAt && <Signed at={a.verifiedAt} by={a.verifiedByName} />],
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
  return (
    <Panel
      title="Cause"
      side={
        editable && (
          <Button look="secondary" onClick={() => setEditing(true)}>
            {a.rootCause ? 'Change' : 'Record the cause'}
          </Button>
        )
      }
    >
      {a.rootCause ? (
        <p className="max-w-prose pt-3.5 break-words whitespace-pre-line">{a.rootCause}</p>
      ) : (
        <Empty>The cause is not known yet.</Empty>
      )}
      {editing && editable && (
        <Sheet title="Cause" onClose={() => setEditing(false)}>
          <Opened record={a}>
            {(opened) => (
              <Form
                submit="Save cause"
                done="Cause saved"
                onSubmit={async (values) => {
                  const params = { path: { id: a.id } }
                  const body = { rootCause: values.text('rootCause'), version: opened.version }
                  await data(api.PUT('/api/corrective-actions/{id}/root-cause', { params, body }))
                  setEditing(false)
                  await refresh()
                }}
              >
                <TextArea
                  label="Why did the defect happen?"
                  name="rootCause"
                  defaultValue={opened.rootCause ?? ''}
                  hint="Ask “why” until the answer is something you can change."
                />
              </Form>
            )}
          </Opened>
        </Sheet>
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
        editable && (
          <Button look="secondary" onClick={() => setAdding(true)}>
            Add task
          </Button>
        )
      }
    >
      {adding && editable && (
        <Sheet title="New task" onClose={() => setAdding(false)}>
          <Form
            submit="Add task"
            done="Task added"
            onSubmit={async (values) => {
              const body = {
                description: values.text('description'),
                assigneeId: values.choice('assigneeId'),
                dueOn: values.date('dueOn'),
                version: a.version,
              }
              await data(api.POST('/api/corrective-actions/{id}/tasks', { params: { path: { id: a.id } }, body }))
              setAdding(false)
              await refresh()
            }}
          >
            <TextArea label="What has to be done?" name="description" />
            <div className="grid gap-5 sm:grid-cols-2">
              <Select
                label="By whom?"
                name="assigneeId"
                hint={people.isError ? 'The list could not be loaded. Close this and try again.' : undefined}
              >
                {people.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName}
                  </option>
                ))}
              </Select>
              <Input label="Until when?" name="dueOn" type="date" min={isoDate(new Date())} />
            </div>
          </Form>
        </Sheet>
      )}
      {a.tasks.length === 0 ? (
        <Empty>No tasks yet. The work starts when the cause and a first task are recorded.</Empty>
      ) : (
        <ul className="-mb-4 divide-y divide-line">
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
    <li className="flex items-start gap-3.5 py-4">
      <span
        aria-hidden="true"
        className={`grid w-5 shrink-0 place-items-center ${
          task.completedAt ? 'mt-0.5 h-5 bg-ink text-ground' : 'mt-3 h-0.5 bg-ink'
        }`}
      >
        {task.completedAt && <Icon name="check" className="size-3.5" />}
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-3">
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
          {!task.completedAt && mine && task.actionStatus === 'ANALYSIS' && (
            <p className="mt-1 text-sm">This can be completed when the cause is recorded.</p>
          )}
        </div>
        {!task.completedAt && mine && task.actionStatus === 'IN_PROGRESS' && (
          <Button look="secondary" onClick={() => setCompleting(true)}>
            Complete
          </Button>
        )}
      </div>
      {completing && !task.completedAt && (
        <Sheet title="Complete this task" onClose={() => setCompleting(false)}>
          <p className="mb-5 break-words">{task.description}</p>
          <Form
            submit="Complete task"
            done="Task completed"
            onSubmit={async (values) => {
              const body = { note: values.text('note') || null }
              await data(api.POST('/api/tasks/{id}/complete', { params: { path: { id: task.id } }, body }))
              setCompleting(false)
              await refresh()
            }}
          >
            <TextArea label="What was done? (optional)" name="note" />
          </Form>
        </Sheet>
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
    <Panel title="Verification" face>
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
          done={effective ? 'Corrective action closed' : 'Sent back for more work'}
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
            <label className="flex min-h-10 items-center gap-3">
              <input
                type="radio"
                name="effective"
                className="size-5"
                checked={effective}
                onChange={() => setEffective(true)}
              />
              Yes, the defect did not come back
            </label>
            <label className="flex min-h-10 items-center gap-3">
              <input
                type="radio"
                name="effective"
                className="size-5"
                checked={!effective}
                onChange={() => setEffective(false)}
              />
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
    queryFn: () =>
      everything((page) =>
        api.GET('/api/nonconformities', { params: { query: { correctiveActionId: actionId, page } } }),
      ),
  })
  return (
    <Panel title="Nonconformities behind it">
      <Loaded query={linked}>
        {(items) =>
          items.length === 0 ? (
            <Empty>
              None. Choose one of the <TextLink to="/nonconformities">nonconformities</TextLink> and link it on its
              page.
            </Empty>
          ) : (
            <DataTable
              caption="Linked nonconformities"
              rows={items}
              rowKey={(n) => n.id}
              columns={[
                {
                  name: 'Number',
                  oneLine: true,
                  cell: (n) => (
                    <TextLink row to={`/nonconformities/${n.id}`}>
                      {ncNumber(n.number)}
                    </TextLink>
                  ),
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
