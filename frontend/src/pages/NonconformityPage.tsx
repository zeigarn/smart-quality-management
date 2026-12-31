import { useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { api, ApiError, data, everything, type Schemas } from '../api/client'
import { formatTime } from '../format'
import { caNumber, ncNumber, type Disposition } from '../labels'
import { t } from '../language'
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
            above={<BackLink to={`/lots/${n.lotId}`}>{t.common.lotNamed(n.lotNumber)}</BackLink>}
          >
            <NonconformityTag status={n.status} large />
          </PageTitle>
          <div className="grid items-start gap-9 lg:grid-cols-[5fr_7fr] lg:gap-x-12">
            <Panel title={t.nonconformity.found} plain>
              <p className="mb-5 max-w-prose text-base break-words whitespace-pre-line">{n.description}</p>
              <Facts
                items={[
                  [t.common.product, `${n.productCode} ${n.productName}`],
                  [t.common.severity, <SeverityText severity={n.severity} />],
                  [t.report.affected, n.quantityAffected],
                  [t.nonconformity.removed, n.quantityRemoved],
                  [
                    t.nonconformity.foundBy,
                    n.inspectionId ? (
                      <TextLink to={`/inspections/${n.inspectionId}`}>{t.nonconformity.inspection}</TextLink>
                    ) : (
                      t.nonconformity.byHand
                    ),
                  ],
                  [t.nonconformities.reported, <Signed at={n.reportedAt} by={n.reportedByName} />],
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
    <Panel title={t.nonconformity.decision} face>
      <div className="grid gap-5">
        {n.disposition && (
          <>
            <div>
              <p className="text-[1.75rem] leading-tight font-medium [font-stretch:87%]">
                {t.dispositions[n.disposition]}
              </p>
              <p className="mt-2 max-w-prose text-base break-words whitespace-pre-line">{n.dispositionReason}</p>
            </div>
            <div className="text-muted">
              {n.decidedAt && <Done what="decided" at={n.decidedAt} by={n.decidedByName} />}
              {n.approvedAt && <Done what="approved" at={n.approvedAt} by={n.approvedByName} />}
            </div>
          </>
        )}
        {n.closedAt && (
          <div className={n.disposition ? 'border-t border-line pt-4' : ''}>
            <p className="max-w-prose text-base break-words whitespace-pre-line">{n.closingNote}</p>
            <div className="mt-2 text-muted">
              <Done what={n.status === 'CANCELLED' ? 'cancelled' : 'closed'} at={n.closedAt} by={n.closedByName} />
            </div>
          </div>
        )}
        <NextStep n={n} />
      </div>
    </Panel>
  )
}

const Done = ({
  what,
  at,
  by,
}: {
  what: Parameters<typeof t.nonconformity.done>[0]
  at: string
  by: string | null
}) => <p>{t.nonconformity.done(what, <span className="font-medium text-ink">{by}</span>, formatTime(at))}</p>

/** The one thing that can be done now, or who has to do it. */
function NextStep({ n }: { n: Nonconformity }) {
  const can = useCan()
  const me = useMe()
  const refresh = useRefresh()
  const [other, setOther] = useState(false)
  const params = { path: { id: n.id } }
  const version = n.version

  if (n.status === 'OPEN') {
    if (!can.decide) return <Info>{t.nonconformity.whoDecides}</Info>
    return (
      <>
        <Form
          submit={t.nonconformity.save}
          done={t.nonconformity.saved}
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
          <Select label={t.nonconformity.what} name="disposition" hint={t.nonconformity.whatHint}>
            {options(t.dispositions)}
          </Select>
          <TextArea label={t.common.reason} name="reason" />
        </Form>
        {!n.inspectionId && (can.approve || n.reportedBy === me.id) && (
          <div>
            <Button look="secondary" onClick={() => setOther(true)}>
              {t.nonconformity.mistake}
            </Button>
          </div>
        )}
        {other && (
          <Sheet title={t.nonconformity.cancelTitle} onClose={() => setOther(false)}>
            <Form
              submit={t.nonconformity.cancel}
              done={t.nonconformity.cancelled}
              look="danger"
              onSubmit={async (values) => {
                const body = { note: values.text('note'), version }
                await data(api.POST('/api/nonconformities/{id}/cancel', { params, body }))
                await refresh()
              }}
            >
              <TextArea label={t.nonconformity.whyMistake} name="note" />
            </Form>
          </Sheet>
        )}
      </>
    )
  }

  if (n.status === 'AWAITING_APPROVAL') {
    if (!can.approve) return <Info>{t.nonconformity.whoApproves}</Info>
    const own = n.decidedBy === me.id
    const answer = async (approved: boolean, note: string | null) => {
      await data(api.POST('/api/nonconformities/{id}/approval', { params, body: { approved, note, version } }))
      await refresh()
    }
    return (
      <>
        {own ? (
          <Info>{t.nonconformity.ownDecision}</Info>
        ) : (
          <Form
            submit={t.nonconformity.approve}
            done={t.nonconformity.approved}
            onSubmit={() => answer(true, null)}
            onCancel={() => setOther(true)}
            cancel={t.nonconformity.refuse}
          >
            <p className="border-t border-line pt-4 text-base">{t.nonconformity.approval}</p>
          </Form>
        )}
        {own && (
          <div>
            <Button look="secondary" onClick={() => setOther(true)}>
              {t.nonconformity.withdrawDecision}
            </Button>
          </div>
        )}
        {other && (
          <Sheet
            title={own ? t.nonconformity.withdrawDecision : t.nonconformity.refuse}
            onClose={() => setOther(false)}
          >
            <Form
              submit={own ? t.nonconformity.withdraw : t.nonconformity.refuse}
              done={own ? t.nonconformity.withdrawn : t.nonconformity.refused}
              look="danger"
              onSubmit={(values) => answer(false, values.text('note'))}
            >
              <TextArea
                label={own ? t.nonconformity.why : t.nonconformity.whyNot}
                name="note"
                hint={t.nonconformity.newDecision}
              />
            </Form>
          </Sheet>
        )}
      </>
    )
  }

  if (n.status === 'IN_PROGRESS') {
    if (!can.decide) return <Info>{t.nonconformity.whoCloses}</Info>
    const overlaps = (n.disposition === 'SCRAP' || n.disposition === 'RETURN') && n.removedByOthers > 0
    return (
      <Form
        submit={t.nonconformity.close}
        done={t.nonconformity.closed}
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
            label={t.nonconformity.alreadyGone(n.quantityAffected)}
            name="alreadyRemoved"
            inputMode="numeric"
            autoComplete="off"
            hint={t.nonconformity.alreadyGoneHint(n.removedByOthers)}
          />
        )}
        <TextArea
          label={t.nonconformity.whatDone}
          name="note"
          hint={
            n.disposition === 'REWORK'
              ? t.nonconformity.afterRework
              : n.disposition === 'USE_AS_IS'
                ? t.nonconformity.afterUse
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
    <Panel title={t.nonconformity.action} plain>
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
              onClick={() => void run(() => link(null)).then((worked) => worked && notify(t.nonconformity.unlinked))}
            >
              {t.nonconformity.unlink}
            </Button>
          )}
        </>
      ) : (
        <>
          <p className="text-muted">{t.nonconformity.actionText}</p>
          {editable && (
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Button look="secondary" onClick={() => setMode('open')}>
                {t.nonconformity.openAction}
              </Button>
              <Button look="secondary" onClick={() => setMode('link')}>
                {t.nonconformity.linkExisting}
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
        <Sheet title={t.actions.new} onClose={close}>
          <Form
            submit={t.actions.open}
            done={t.actions.opened}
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
        <Sheet title={t.nonconformity.linkTitle} onClose={close}>
          <Loaded query={actions}>
            {(items) =>
              items.length === 0 ? (
                <Empty>{t.nonconformity.noneOpen}</Empty>
              ) : (
                <Form
                  submit={t.nonconformity.link}
                  done={t.nonconformity.linked}
                  onSubmit={async (values) => {
                    const chosen = values.choice('correctiveActionId')
                    // The server takes no action for the wish to remove the link, so an open choice is not sent.
                    if (chosen) await link(chosen)
                  }}
                >
                  <Select label={t.nonconformity.openOne} name="correctiveActionId">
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
