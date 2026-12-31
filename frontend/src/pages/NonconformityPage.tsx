import { useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { api, ApiError, data, everything, type Schemas } from '../api/client'
import { formatTime } from '../format'
import { caNumber, dispositions, ncNumber, type Disposition } from '../labels'
import { useCan, useMe } from '../session'
import { ActionFields } from '../ui/ActionFields'
import { Button, ErrorMessage, Form, Input, options, Select, TextArea, useSubmit } from '../ui/form'
import { History } from '../ui/History'
import { BackLink, Empty, Facts, Loaded, PageTitle, Panel, Signed, TextLink } from '../ui/layout'
import { useNotify } from '../ui/notice'
import { Sheet } from '../ui/sheet'
import { NonconformityTag, SeverityText } from '../ui/tag'
import { useRefresh } from './queries'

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
            above={<BackLink to={`/lots/${n.lotId}`}>Lot {n.lotNumber}</BackLink>}
          >
            <NonconformityTag status={n.status} large />
          </PageTitle>
          <div className="grid items-start gap-9 lg:grid-cols-[5fr_7fr] lg:gap-x-12">
            <Panel title="What was found" plain>
              <p className="mb-5 max-w-prose text-base break-words whitespace-pre-line">{n.description}</p>
              <Facts
                items={[
                  ['Product', `${n.productCode} ${n.productName}`],
                  ['Severity', <SeverityText severity={n.severity} />],
                  ['Parts affected', n.quantityAffected],
                  ['Parts removed from the lot', n.quantityRemoved],
                  [
                    'Found by',
                    n.inspectionId ? (
                      <TextLink to={`/inspections/${n.inspectionId}`}>Inspection</TextLink>
                    ) : (
                      'Report by hand'
                    ),
                  ],
                  ['Reported', <Signed at={n.reportedAt} by={n.reportedByName} />],
                ]}
              />
            </Panel>
            <Decision key={n.status} n={n} />
            <CorrectiveAction n={n} />
            <History
              entityId={n.id}
              shown={[n.lotNumber, n.severity, n.description, n.dispositionReason, n.closingNote]}
            />
          </div>
        </>
      )}
    </Loaded>
  )
}

function Decision({ n }: { n: Nonconformity }) {
  return (
    <Panel title="Decision" face>
      <div className="grid gap-5">
        {n.disposition && (
          <>
            <div>
              <p className="text-[1.75rem] leading-tight font-medium [font-stretch:87%]">
                {dispositions[n.disposition]}
              </p>
              <p className="mt-2 max-w-prose text-base break-words whitespace-pre-line">{n.dispositionReason}</p>
            </div>
            <div className="text-muted">
              {n.decidedAt && <Done what="Decided" at={n.decidedAt} by={n.decidedByName} />}
              {n.approvedAt && <Done what="Approved" at={n.approvedAt} by={n.approvedByName} />}
            </div>
          </>
        )}
        {n.closedAt && (
          <div className={n.disposition ? 'border-t border-line pt-4' : ''}>
            <p className="max-w-prose text-base break-words whitespace-pre-line">{n.closingNote}</p>
            <div className="mt-2 text-muted">
              <Done what={n.status === 'CANCELLED' ? 'Cancelled' : 'Closed'} at={n.closedAt} by={n.closedByName} />
            </div>
          </div>
        )}
        <NextStep n={n} />
      </div>
    </Panel>
  )
}

const Done = ({ what, at, by }: { what: string; at: string; by: string | null }) => (
  <p>
    {what} by <span className="font-medium text-ink">{by}</span>, {formatTime(at)}
  </p>
)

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
    return (
      <>
        <Form
          submit="Save decision"
          done="Decision saved"
          onSubmit={async (values) => {
            const body = {
              disposition: values.choice('disposition') as Disposition,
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
        {!n.inspectionId && (can.approve || n.reportedBy === me.id) && (
          <div>
            <Button look="secondary" onClick={() => setOther(true)}>
              Reported by mistake
            </Button>
          </div>
        )}
        {other && (
          <Sheet title="Cancel this nonconformity" onClose={() => setOther(false)}>
            <Form
              submit="Cancel nonconformity"
              done="Nonconformity cancelled"
              look="danger"
              onSubmit={async (values) => {
                const body = { note: values.text('note'), version }
                await data(api.POST('/api/nonconformities/{id}/cancel', { params, body }))
                await refresh()
              }}
            >
              <TextArea label="Why was the report a mistake?" name="note" />
            </Form>
          </Sheet>
        )}
      </>
    )
  }

  if (n.status === 'AWAITING_APPROVAL') {
    if (!can.approve) return <Info>A manager has to approve this decision.</Info>
    const own = n.decidedBy === me.id
    const answer = async (approved: boolean, note: string | null) => {
      await data(api.POST('/api/nonconformities/{id}/approval', { params, body: { approved, note, version } }))
      await refresh()
    }
    return (
      <>
        {own ? (
          <Info>You made this decision, so another manager has to approve it.</Info>
        ) : (
          <Form
            submit="Approve"
            done="Decision approved"
            onSubmit={() => answer(true, null)}
            onCancel={() => setOther(true)}
            cancel="Do not approve"
          >
            <p className="border-t border-line pt-4 text-base">
              With your approval the defective parts may be used as they are.
            </p>
          </Form>
        )}
        {own && (
          <div>
            <Button look="secondary" onClick={() => setOther(true)}>
              Withdraw the decision
            </Button>
          </div>
        )}
        {other && (
          <Sheet title={own ? 'Withdraw the decision' : 'Do not approve'} onClose={() => setOther(false)}>
            <Form
              submit={own ? 'Withdraw' : 'Do not approve'}
              done={own ? 'Decision withdrawn' : 'Decision not approved'}
              look="danger"
              onSubmit={(values) => answer(false, values.text('note'))}
            >
              <TextArea
                label={own ? 'Why?' : 'Why not?'}
                name="note"
                hint="The nonconformity then needs a new decision."
              />
            </Form>
          </Sheet>
        )}
      </>
    )
  }

  if (n.status === 'IN_PROGRESS') {
    if (!can.decide) return <Info>An engineer or a manager closes this when the decision is carried out.</Info>
    const overlaps = (n.disposition === 'SCRAP' || n.disposition === 'RETURN') && n.removedByOthers > 0
    return (
      <Form
        submit="Close nonconformity"
        done="Nonconformity closed"
        onSubmit={async (values) => {
          const alreadyRemoved = overlaps ? values.number('alreadyRemoved') : null
          const body = { note: values.text('note'), alreadyRemoved, version }
          try {
            await data(api.POST('/api/nonconformities/{id}/close', { params, body }))
          } catch (e) {
            // Someone has just removed parts for another reason. The form then asks about them.
            if (e instanceof ApiError && e.code === 'parts-already-removed') await refresh()
            throw e
          }
          await refresh()
        }}
      >
        {overlaps && (
          <Input
            label={`How many of these ${n.quantityAffected} parts were already gone?`}
            name="alreadyRemoved"
            inputMode="numeric"
            autoComplete="off"
            hint={`${n.removedByOthers} parts of this lot were scrapped or returned for another reason. A part with two defects leaves the lot only once.`}
          />
        )}
        <TextArea
          label="What was done?"
          name="note"
          hint={
            n.disposition === 'REWORK'
              ? 'Close this after the rework. Then the lot has to be inspected again.'
              : n.disposition === 'USE_AS_IS'
                ? 'Such as where the use as is was written down. After this the lot can be released.'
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
  const refresh = useRefresh()
  const [mode, setMode] = useState<'open' | 'link' | null>(null)
  const { error, pending, run } = useSubmit()
  const notify = useNotify()
  const actions = useQuery({
    queryKey: ['actions', 'choice'],
    queryFn: () =>
      everything((page) => api.GET('/api/corrective-actions', { params: { query: { open: true, page } } })),
    enabled: mode === 'link',
  })
  const params = { path: { id: n.id } }
  const close = () => setMode(null)

  async function link(correctiveActionId: string | null) {
    const body = { correctiveActionId, version: n.version }
    await data(api.PUT('/api/nonconformities/{id}/corrective-action', { params, body }))
    close()
    await refresh()
  }

  const editable = can.decide && n.status !== 'CANCELLED'
  return (
    <Panel title="Corrective action" plain>
      {n.correctiveActionId && n.correctiveActionNumber ? (
        <>
          <p>
            <TextLink to={`/corrective-actions/${n.correctiveActionId}`}>
              {caNumber(n.correctiveActionNumber)} {n.correctiveActionTitle}
            </TextLink>
          </p>
          {editable && (
            <Button
              look="secondary"
              className="mt-4"
              disabled={pending}
              onClick={() => void run(() => link(null)).then((worked) => worked && notify('Link removed'))}
            >
              Remove the link
            </Button>
          )}
        </>
      ) : (
        <>
          <p className="text-muted">If this defect keeps coming back, find its cause with a corrective action.</p>
          {editable && (
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Button look="secondary" onClick={() => setMode('open')}>
                Open a corrective action
              </Button>
              <Button look="secondary" onClick={() => setMode('link')}>
                Link to an existing one
              </Button>
            </div>
          )}
        </>
      )}
      {error && (
        <div className="mt-4">
          <ErrorMessage error={error} />
        </div>
      )}
      {mode === 'open' && (
        <Sheet title="New corrective action" onClose={close}>
          <Form
            submit="Open corrective action"
            done="Corrective action opened"
            onSubmit={async (values) => {
              const body = { title: values.text('title'), ownerId: values.choice('ownerId'), version: n.version }
              await data(api.POST('/api/nonconformities/{id}/corrective-action', { params, body }))
              close()
              await refresh()
            }}
          >
            <ActionFields />
          </Form>
        </Sheet>
      )}
      {mode === 'link' && (
        <Sheet title="Link to a corrective action" onClose={close}>
          <Loaded query={actions}>
            {(items) =>
              items.length === 0 ? (
                <Empty>There is no open corrective action.</Empty>
              ) : (
                <Form
                  submit="Link"
                  done="Linked"
                  onSubmit={async (values) => {
                    const chosen = values.choice('correctiveActionId')
                    // The server takes no action for the wish to remove the link, so an open choice is not sent.
                    if (chosen) await link(chosen)
                  }}
                >
                  <Select label="Open corrective action" name="correctiveActionId">
                    {items.map((a) => (
                      <option key={a.id} value={a.id}>
                        {caNumber(a.number)} {a.title}
                      </option>
                    ))}
                  </Select>
                </Form>
              )
            }
          </Loaded>
        </Sheet>
      )}
    </Panel>
  )
}
