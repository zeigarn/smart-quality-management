import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { api, data, everything, type Schemas } from '../api/client'
import { formatDate, formatTime } from '../format'
import { ncNumber } from '../labels'
import { fromServer, t } from '../language'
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
      <PageTitle title={t.common.lotNamed(lot.lotNumber)} above={<BackLink to="/lots">{t.app.lots}</BackLink>}>
        <LotTag status={lot.status} large />
      </PageTitle>
      <div className="grid items-start gap-9 lg:grid-cols-[1fr_21rem] lg:gap-x-10">
        {/* On a phone the two columns are one, with the next thing to do at the top. */}
        <div className="grid min-w-0 gap-9 max-lg:contents">
          <Inspections lot={lot} />
          <div className="min-w-0 max-lg:order-1">
            <Panel
              title={t.app.nonconformities}
              side={
                lot.status !== 'REJECTED' && (
                  <Button look="secondary" onClick={() => setReporting(true)}>
                    {t.lot.report}
                  </Button>
                )
              }
            >
              <Nonconformities lotId={lot.id} />
            </Panel>
          </div>
          {reporting && (
            <Sheet title={t.lot.report} onClose={() => setReporting(false)}>
              <p className="mb-5">{lot.status === 'RELEASED' ? t.lot.reportReleased : t.lot.reportHolds}</p>
              <Form
                submit={t.lot.send}
                done={t.lot.reported}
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
            <Panel title={t.lot.about} plain>
              <Facts
                items={[
                  [
                    t.common.product,
                    <TextLink to={`/products/${lot.productId}`}>{`${lot.productCode} ${lot.productName}`}</TextLink>,
                  ],
                  [t.common.quantity, t.common.parts(lot.quantity)],
                  [t.common.produced, formatDate(lot.producedOn)],
                  [t.lot.recorded, <Signed at={lot.createdAt} by={lot.createdByName} />],
                  [
                    lot.status === 'REJECTED' ? t.lot.rejected : t.lot.released,
                    lot.decidedAt && <Signed at={lot.decidedAt} by={lot.decidedByName} />,
                  ],
                  [t.lot.note, lot.decisionNote],
                  [t.lot.usedAsIs, exceptions.length > 0 ? <Exceptions of={exceptions} /> : null],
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
      title={t.lot.inspections}
      side={
        running ? (
          <Link to={`/inspections/${running.id}`} className={buttonClass()}>
            {t.lot.continue}
          </Link>
        ) : (
          undecided &&
          inspections.isSuccess &&
          nonconformities.isSuccess &&
          !open && (
            <Button look={releasable ? 'secondary' : 'primary'} onClick={() => void start()} disabled={pending}>
              {inspections.data.length === 0 ? t.lot.start : t.lot.again}
            </Button>
          )
        )
      }
    >
      <ErrorMessage error={error} />
      <Loaded query={inspections}>
        {(items) =>
          items.length === 0 ? (
            <Empty>{t.lot.notInspected}</Empty>
          ) : (
            <DataTable
              caption={t.lot.inspectionsOf}
              rows={items}
              rowKey={(i) => i.id}
              columns={[
                {
                  name: t.common.started,
                  oneLine: true,
                  cell: (i) => (
                    <TextLink row to={`/inspections/${i.id}`}>
                      {formatTime(i.startedAt)}
                    </TextLink>
                  ),
                },
                { name: t.lot.by, cell: (i) => i.startedByName },
                { name: t.common.plan, cell: (i) => t.common.revision(i.planRevision) },
                { name: t.lot.result, cell: (i) => <InspectionTag status={i.status} result={i.result} /> },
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
          <Empty>{t.lot.noDefects}</Empty>
        ) : (
          <DataTable
            caption={t.lot.nonconformitiesOf}
            rows={items}
            rowKey={(n) => n.id}
            columns={[
              {
                name: t.common.number,
                oneLine: true,
                cell: (n) => (
                  <TextLink row to={`/nonconformities/${n.id}`}>
                    {ncNumber(n.number)}
                  </TextLink>
                ),
              },
              { name: t.common.defect, cell: (n) => n.defectTypeName },
              { name: t.common.severity, cell: (n) => <SeverityText severity={n.severity} /> },
              { name: t.common.status, cell: (n) => <NonconformityTag status={n.status} /> },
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
    <Panel title={t.lot.release} face>
      <Loaded query={check}>
        {({ againstRelease, againstRejection }) => (
          <div className="grid gap-4">
            {againstRelease.length > 0 ? (
              <div>
                <p className="mb-2 font-medium">{t.lot.notYet}</p>
                <ul className="grid list-disc gap-1 pl-5">
                  {againstRelease.map((reason) => (
                    <li key={reason}>{fromServer(reason)}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="font-medium text-go">
                {t.lot.clear} {!can.decide && t.lot.whoReleases}
              </p>
            )}
            {againstRelease.length === 0 && exceptions.length > 0 && (
              <div>
                <p>{t.lot.exceptions}</p>
                <Exceptions of={exceptions} />
              </div>
            )}
            {can.decide && againstRelease.length === 0 && (
              <Form
                submit={t.lot.releaseLot}
                done={t.lot.lotReleased}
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
                <Input label={t.lot.noteOptional} name="note" />
              </Form>
            )}
            {can.decide && againstRejection.length === 0 && (
              <Button look="danger" onClick={() => setRejecting(true)}>
                {t.lot.rejectWhole}
              </Button>
            )}
            {rejecting && (
              <Sheet title={t.lot.rejectNamed(lot.lotNumber)} onClose={() => setRejecting(false)}>
                <Form
                  submit={t.lot.reject}
                  done={t.lot.lotRejected}
                  look="danger"
                  onSubmit={async (values) => {
                    const body = { note: values.text('note'), version: lot.version }
                    await data(api.POST('/api/lots/{lotId}/reject', { params, body }))
                    await refresh()
                  }}
                >
                  <p>{t.lot.forEver}</p>
                  <TextArea label={t.common.reason} name="note" />
                </Form>
              </Sheet>
            )}
          </div>
        )}
      </Loaded>
    </Panel>
  )
}
