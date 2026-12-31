import { useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { api, data, type Schemas } from '../api/client'
import { formatTime } from '../format'
import { caNumber, dispositions, ncNumber, type Disposition } from '../labels'
import { useCan, useMe } from '../session'
import { Button, Form, Input, options, Select, TextArea } from '../ui/form'
import { History } from '../ui/History'
import { Facts, Loaded, PageTitle, Panel, TextLink } from '../ui/layout'
import { NonconformityTag, SeverityText } from '../ui/tag'
import { usePeople, useRefresh } from './queries'

type Nonconformity = Schemas['NonconformityView']

export function NonconformityPage() {
  const id = useParams().id ?? ''
  const query = useQuery({
    queryKey: ['nonconformities', id],
    queryFn: () => data(api.GET('/api/nonconformities/{id}', { params: { path: { id } } })),
  })
  return (
    <Loaded query={query}>
      {(n) => (
        <>
          <PageTitle
            title={`${ncNumber(n.number)} ${n.defectTypeName}`}
            above={<TextLink to={`/lots/${n.lotId}`}>Lot {n.lotNumber}</TextLink>}
          >
            <NonconformityTag status={n.status} large />
          </PageTitle>
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <div className="grid min-w-0 gap-5">
              <Panel title="What was found">
                <p className="mb-4 max-w-prose break-words whitespace-pre-line">{n.description}</p>
                <Facts
                  items={[
                    ['Product', `${n.productCode} ${n.productName}`],
                    ['Severity', <SeverityText severity={n.severity} />],
                    ['Parts affected', n.quantityAffected],
                    [
                      'Found by',
                      n.inspectionId ? (
                        <TextLink to={`/inspections/${n.inspectionId}`}>Inspection</TextLink>
                      ) : (
                        'Report by hand'
                      ),
                    ],
                    ['Reported', `${formatTime(n.reportedAt)} by ${n.reportedByName}`],
                  ]}
                />
              </Panel>
              <CorrectiveAction n={n} />
            </div>
            <div className="grid min-w-0 gap-5">
              <Decision key={n.version} n={n} />
              <History entityId={n.id} />
            </div>
          </div>
        </>
      )}
    </Loaded>
  )
}

function Decision({ n }: { n: Nonconformity }) {
  return (
    <Panel title="Decision">
      <div className="grid gap-5">
        {n.disposition && (
          <Facts
            items={[
              ['Decision', <strong>{dispositions[n.disposition]}</strong>],
              ['Decided', n.decidedAt && `${formatTime(n.decidedAt)} by ${n.decidedByName}`],
              ['Reason', n.dispositionReason],
              ['Approved', n.approvedAt && `${formatTime(n.approvedAt)} by ${n.approvedByName}`],
            ]}
          />
        )}
        {n.closedAt && (
          <Facts
            items={[
              [n.status === 'CANCELLED' ? 'Cancelled' : 'Closed', `${formatTime(n.closedAt)} by ${n.closedByName}`],
              ['Note', n.closingNote],
            ]}
          />
        )}
        <NextStep n={n} />
      </div>
    </Panel>
  )
}

/** The one thing that can be done now, or who has to do it. */
function NextStep({ n }: { n: Nonconformity }) {
  const can = useCan()
  const me = useMe()
  const refresh = useRefresh()
  const [other, setOther] = useState(false)
  const params = { path: { id: n.id } }
  const version = n.version

  if (n.status === 'OPEN') {
    if (!can.decide) return <Info>An engineer or a manager decides what happens to the parts.</Info>
    if (other)
      return (
        <Form
          submit="Cancel nonconformity"
          look="danger"
          onCancel={() => setOther(false)}
          onSubmit={async (values) => {
            await data(
              api.POST('/api/nonconformities/{id}/cancel', { params, body: { note: values.text('note'), version } }),
            )
            await refresh()
          }}
        >
          <TextArea label="Why was the report a mistake?" name="note" />
        </Form>
      )
    return (
      <>
        <Form
          submit="Save decision"
          onSubmit={async (values) => {
            const body = {
              disposition: values.text('disposition') as Disposition,
              reason: values.text('reason'),
              version,
            }
            await data(api.POST('/api/nonconformities/{id}/disposition', { params, body }))
            await refresh()
          }}
        >
          <Select
            label="What happens to the parts?"
            name="disposition"
            hint="“Use as is” needs the approval of another person."
          >
            {options(dispositions)}
          </Select>
          <TextArea label="Reason" name="reason" />
        </Form>
        {!n.inspectionId && (
          <div>
            <Button look="secondary" onClick={() => setOther(true)}>
              Reported by mistake
            </Button>
          </div>
        )}
      </>
    )
  }

  if (n.status === 'AWAITING_APPROVAL') {
    if (!can.approve) return <Info>A manager has to approve this decision.</Info>
    const own = n.decidedBy === me.id
    const answer = (approved: boolean) => async (note: string | null) => {
      await data(api.POST('/api/nonconformities/{id}/approval', { params, body: { approved, note, version } }))
      await refresh()
    }
    if (other)
      return (
        <Form
          submit="Do not approve"
          look="danger"
          onCancel={() => setOther(false)}
          onSubmit={(values) => answer(false)(values.text('note'))}
        >
          <TextArea label="Why not?" name="note" hint="The nonconformity then needs a new decision." />
        </Form>
      )
    return (
      <>
        {own ? (
          <Info>You made this decision, so another manager has to approve it.</Info>
        ) : (
          <Form submit="Approve" onSubmit={() => answer(true)(null)}>
            <p>With your approval the defective parts may be used as they are.</p>
          </Form>
        )}
        <div>
          <Button look="secondary" onClick={() => setOther(true)}>
            {own ? 'Withdraw the decision' : 'Do not approve'}
          </Button>
        </div>
      </>
    )
  }

  if (n.status === 'IN_PROGRESS') {
    if (!can.decide) return <Info>An engineer or a manager closes this when the decision is carried out.</Info>
    return (
      <Form
        submit="Close nonconformity"
        onSubmit={async (values) => {
          await data(
            api.POST('/api/nonconformities/{id}/close', { params, body: { note: values.text('note'), version } }),
          )
          await refresh()
        }}
      >
        <TextArea
          label="What was done?"
          name="note"
          hint={
            n.disposition === 'REWORK'
              ? 'Close this after the rework. Then the lot has to be inspected again.'
              : undefined
          }
        />
      </Form>
    )
  }
  return null
}

const Info = ({ children }: { children: ReactNode }) => <p className="text-muted">{children}</p>

function CorrectiveAction({ n }: { n: Nonconformity }) {
  const can = useCan()
  const me = useMe()
  const refresh = useRefresh()
  const people = usePeople(can.decide)
  const [mode, setMode] = useState<'open' | 'link' | null>(null)
  const actions = useQuery({
    queryKey: ['actions', 'choice'],
    queryFn: () => data(api.GET('/api/corrective-actions', { params: { query: { open: true } } })),
    enabled: mode === 'link',
  })
  const params = { path: { id: n.id } }
  return (
    <Panel title="Corrective action">
      {n.correctiveActionId && n.correctiveActionNumber ? (
        <p>
          <TextLink to={`/corrective-actions/${n.correctiveActionId}`}>
            {caNumber(n.correctiveActionNumber)} {n.correctiveActionTitle}
          </TextLink>
        </p>
      ) : (
        <p className="text-muted">If this defect keeps coming back, find its cause with a corrective action.</p>
      )}
      {can.decide && n.status !== 'CANCELLED' && !n.correctiveActionId && !mode && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button look="secondary" onClick={() => setMode('open')}>
            Open a corrective action
          </Button>
          <Button look="secondary" onClick={() => setMode('link')}>
            Link to an existing one
          </Button>
        </div>
      )}
      {mode === 'open' && (
        <div className="mt-4">
          <Form
            submit="Open corrective action"
            onCancel={() => setMode(null)}
            onSubmit={async (values) => {
              const body = { title: values.text('title'), ownerId: values.text('ownerId'), version: n.version }
              await data(api.POST('/api/nonconformities/{id}/corrective-action', { params, body }))
              setMode(null)
              await refresh()
            }}
          >
            <Input label="Title" name="title" hint="What should not happen again?" />
            <Select
              label="Owner"
              name="ownerId"
              key={people.isSuccess ? 'ready' : 'loading'}
              defaultValue={me.id}
              hint="Someone else verifies the result."
            >
              {people.data
                ?.filter((p) => p.role !== 'OPERATOR')
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName}
                  </option>
                ))}
            </Select>
          </Form>
        </div>
      )}
      {mode === 'link' && (
        <div className="mt-4">
          <Form
            submit="Link"
            onCancel={() => setMode(null)}
            onSubmit={async (values) => {
              const body = { correctiveActionId: values.text('correctiveActionId'), version: n.version }
              await data(api.PUT('/api/nonconformities/{id}/corrective-action', { params, body }))
              setMode(null)
              await refresh()
            }}
          >
            <Select label="Open corrective action" name="correctiveActionId">
              {actions.data?.items.map((a) => (
                <option key={a.id} value={a.id}>
                  {caNumber(a.number)} {a.title}
                </option>
              ))}
            </Select>
          </Form>
        </div>
      )}
    </Panel>
  )
}
