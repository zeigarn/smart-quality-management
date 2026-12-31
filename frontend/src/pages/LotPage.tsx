import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { api, data, everything, type Schemas } from '../api/client'
import { formatDate, formatTime } from '../format'
import { ncNumber } from '../labels'
import { useCan } from '../session'
import { Button, buttonClass, ErrorMessage, Form, Input, TextArea, useSubmit } from '../ui/form'
import { History } from '../ui/History'
import { BackLink, DataTable, Empty, Facts, Loaded, PageTitle, Panel, Signed, TextLink } from '../ui/layout'
import { readReport, ReportFields } from '../ui/ReportFields'
import { Sheet } from '../ui/sheet'
import { InspectionTag, LotTag, NonconformityTag, SeverityText } from '../ui/tag'
import { useRefresh } from './queries'

type Lot = Schemas['LotView']

export function LotPage() {
  const id = useParams().id ?? ''
  const lot = useQuery({
    queryKey: ['lots', id],
    queryFn: () => data(api.GET('/api/lots/{id}', { params: { path: { id } } })),
  })
  return <Loaded query={lot}>{(value) => <Content key={value.id} lot={value} />}</Loaded>
}

function Content({ lot }: { lot: Lot }) {
  const [reporting, setReporting] = useState(false)
  const refresh = useRefresh()
  const exceptions = useExceptions(lot.id)
  return (
    <>
      <PageTitle title={`Lot ${lot.lotNumber}`} above={<BackLink to="/lots">Lots</BackLink>}>
        <LotTag status={lot.status} large />
      </PageTitle>
      <div className="grid items-start gap-9 lg:grid-cols-[1fr_21rem] lg:gap-x-10">
        {/* On a phone the two columns are one, with the next thing to do at the top. */}
        <div className="grid min-w-0 gap-9 max-lg:contents">
          <Inspections lot={lot} />
          <div className="min-w-0 max-lg:order-1">
            <Panel
              title="Nonconformities"
              side={
                lot.status !== 'REJECTED' && (
                  <Button look="secondary" onClick={() => setReporting(true)}>
                    Report a defect
                  </Button>
                )
              }
            >
              <Nonconformities lotId={lot.id} />
            </Panel>
          </div>
          {reporting && (
            <Sheet title="Report a defect" onClose={() => setReporting(false)}>
              <p className="mb-5">
                {lot.status === 'RELEASED'
                  ? 'This lot is released. Your report takes the release back and puts the lot on hold.'
                  : 'Your report puts the lot on hold.'}
              </p>
              <Form
                submit="Report defect"
                done="Defect reported, lot on hold"
                onSubmit={async (values) => {
                  const body = { lotId: lot.id, report: readReport(values) }
                  await data(api.POST('/api/nonconformities', { body }))
                  setReporting(false)
                  await refresh()
                }}
              >
                <ReportFields quantity={lot.quantity} />
              </Form>
            </Sheet>
          )}
          <div className="min-w-0 max-lg:order-2 empty:hidden">
            <History entityId={lot.id} />
          </div>
        </div>
        <div className="grid min-w-0 gap-9 max-lg:contents">
          {(lot.status === 'PENDING' || lot.status === 'ON_HOLD') && (
            <div className="min-w-0 max-lg:order-1">
              <Decision lot={lot} />
            </div>
          )}
          <div className="min-w-0 max-lg:order-1">
            <Panel title="About this lot" plain>
              <Facts
                items={[
                  [
                    'Product',
                    <TextLink to={`/products/${lot.productId}`}>{`${lot.productCode} ${lot.productName}`}</TextLink>,
                  ],
                  ['Quantity', `${lot.quantity} parts`],
                  ['Produced', formatDate(lot.producedOn)],
                  ['Recorded', <Signed at={lot.createdAt} by={lot.createdByName} />],
                  [
                    lot.status === 'REJECTED' ? 'Rejected' : 'Released',
                    lot.decidedAt && <Signed at={lot.decidedAt} by={lot.decidedByName} />,
                  ],
                  ['Note', lot.decisionNote],
                  ['Used as is', exceptions.length > 0 ? <Exceptions of={exceptions} /> : null],
                ]}
              />
            </Panel>
          </div>
        </div>
      </div>
    </>
  )
}

function Inspections({ lot }: { lot: Lot }) {
  const navigate = useNavigate()
  const refresh = useRefresh()
  const { error, pending, run } = useSubmit()
  const inspections = useQuery({
    queryKey: ['lots', lot.id, 'inspections'],
    queryFn: () => data(api.GET('/api/lots/{lotId}/inspections', { params: { path: { lotId: lot.id } } })),
  })
  const start = () =>
    run(async () => {
      const started = await data(api.POST('/api/lots/{lotId}/inspections', { params: { path: { lotId: lot.id } } }))
      await refresh()
      await navigate(`/inspections/${started.summary.id}`)
    })
  const nonconformities = useNonconformitiesOf(lot.id)
  const open = nonconformities.data?.some((n) => n.status !== 'CLOSED' && n.status !== 'CANCELLED')
  const undecided = lot.status === 'PENDING' || lot.status === 'ON_HOLD'
  const running = inspections.data?.find((i) => i.status === 'IN_PROGRESS')
  const releasable = useDecisionCheck(lot).data?.againstRelease.length === 0
  return (
    <Panel
      title="Inspections"
      side={
        running ? (
          <Link to={`/inspections/${running.id}`} className={buttonClass()}>
            Continue the inspection
          </Link>
        ) : (
          undecided &&
          inspections.isSuccess &&
          nonconformities.isSuccess &&
          !open && (
            <Button look={releasable ? 'secondary' : 'primary'} onClick={() => void start()} disabled={pending}>
              {inspections.data.length === 0 ? 'Start inspection' : 'Inspect again'}
            </Button>
          )
        )
      }
    >
      <ErrorMessage error={error} />
      <Loaded query={inspections}>
        {(items) =>
          items.length === 0 ? (
            <Empty>This lot has not been inspected yet.</Empty>
          ) : (
            <DataTable
              caption="Inspections of this lot"
              rows={items}
              rowKey={(i) => i.id}
              columns={[
                {
                  name: 'Started',
                  oneLine: true,
                  cell: (i) => (
                    <TextLink row to={`/inspections/${i.id}`}>
                      {formatTime(i.startedAt)}
                    </TextLink>
                  ),
                },
                { name: 'By', cell: (i) => i.startedByName },
                { name: 'Plan', cell: (i) => `Revision ${i.planRevision}` },
                { name: 'Result', cell: (i) => <InspectionTag status={i.status} result={i.result} /> },
              ]}
            />
          )
        }
      </Loaded>
    </Panel>
  )
}

/** Defects that were approved to stay in the lot. They belong to every decision about it, and to a released lot. */
function useExceptions(lotId: string) {
  return useNonconformitiesOf(lotId).data?.filter((n) => n.disposition === 'USE_AS_IS' && n.status === 'CLOSED') ?? []
}

const Exceptions = ({ of }: { of: Schemas['NonconformityView'][] }) =>
  of.map((n) => (
    <span key={n.id} className="block">
      <TextLink to={`/nonconformities/${n.id}`}>
        {ncNumber(n.number)} {n.defectTypeName}
      </TextLink>
    </span>
  ))

function useNonconformitiesOf(lotId: string) {
  return useQuery({
    queryKey: ['nonconformities', { lotId }],
    queryFn: () => everything((page) => api.GET('/api/nonconformities', { params: { query: { lotId, page } } })),
  })
}

function Nonconformities({ lotId }: { lotId: string }) {
  const query = useNonconformitiesOf(lotId)
  return (
    <Loaded query={query}>
      {(items) =>
        items.length === 0 ? (
          <Empty>No defects have been reported for this lot.</Empty>
        ) : (
          <DataTable
            caption="Nonconformities of this lot"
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
              { name: 'Defect', cell: (n) => n.defectTypeName },
              { name: 'Severity', cell: (n) => <SeverityText severity={n.severity} /> },
              { name: 'Status', cell: (n) => <NonconformityTag status={n.status} /> },
            ]}
          />
        )
      }
    </Loaded>
  )
}

function useDecisionCheck(lot: Lot) {
  return useQuery({
    queryKey: ['lots', lot.id, 'decision-check'],
    queryFn: () => data(api.GET('/api/lots/{lotId}/decision-check', { params: { path: { lotId: lot.id } } })),
    enabled: lot.status === 'PENDING' || lot.status === 'ON_HOLD',
  })
}

/** Says what is missing for a release, so nobody has to know the rules by heart. */
function Decision({ lot }: { lot: Lot }) {
  const can = useCan()
  const refresh = useRefresh()
  const [rejecting, setRejecting] = useState(false)
  const check = useDecisionCheck(lot)
  const exceptions = useExceptions(lot.id)
  const params = { path: { lotId: lot.id } }
  return (
    <Panel title="Release" face>
      <Loaded query={check}>
        {({ againstRelease, againstRejection }) => (
          <div className="grid gap-4">
            {againstRelease.length > 0 ? (
              <div>
                <p className="mb-2 font-medium">This lot cannot be released yet:</p>
                <ul className="grid list-disc gap-1 pl-5">
                  {againstRelease.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="font-medium text-go">
                Nothing stands in the way. {!can.decide && 'An engineer or a manager can release this lot.'}
              </p>
            )}
            {againstRelease.length === 0 && exceptions.length > 0 && (
              <div>
                <p>These defects stay in the lot, approved for use as is:</p>
                <Exceptions of={exceptions} />
              </div>
            )}
            {can.decide && againstRelease.length === 0 && (
              <Form
                submit="Release lot"
                done="Lot released"
                onSubmit={async (values) => {
                  await data(
                    api.POST('/api/lots/{lotId}/release', {
                      params,
                      body: { note: values.text('note') || null, version: lot.version },
                    }),
                  )
                  await refresh()
                }}
              >
                <Input label="Note (optional)" name="note" />
              </Form>
            )}
            {can.decide && againstRejection.length === 0 && (
              <Button look="danger" onClick={() => setRejecting(true)}>
                Reject the whole lot
              </Button>
            )}
            {rejecting && (
              <Sheet title={`Reject lot ${lot.lotNumber}`} onClose={() => setRejecting(false)}>
                <Form
                  submit="Reject lot"
                  done="Lot rejected"
                  look="danger"
                  onSubmit={async (values) => {
                    const body = { note: values.text('note'), version: lot.version }
                    await data(api.POST('/api/lots/{lotId}/reject', { params, body }))
                    await refresh()
                  }}
                >
                  <p>A rejected lot can never be released again.</p>
                  <TextArea label="Reason" name="note" />
                </Form>
              </Sheet>
            )}
          </div>
        )}
      </Loaded>
    </Panel>
  )
}
