import { skipToken, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { api, data } from '../api/client'
import { formatDate, formatWeekday } from '../format'
import { caNumber, ncNumber, type NonconformityStatus } from '../labels'
import { t } from '../language'
import { useCan } from '../session'
import { buttonClass } from '../ui/form'
import { Icon } from '../ui/icons'
import { Empty, Loaded, PageTitle, Panel, TextLink } from '../ui/layout'
import { Shape, tones, type Tone } from '../ui/tag'

export function HomePage() {
  const can = useCan()
  return (
    <>
      <PageTitle title={t.app.today} above={formatWeekday(new Date())}>
        <Link to="/lots/new" className={buttonClass()}>
          {t.home.newLot}
        </Link>
      </PageTitle>
      <div className="grid items-start gap-10 lg:grid-cols-[3fr_2fr] lg:gap-x-16">
        <div className="grid min-w-0 gap-10">
          {can.decide && <Attention />}
          <MyTasks />
        </div>
        <Waiting />
      </div>
    </>
  )
}

interface Matter {
  count: number
  /** Follows on the number. */
  what: (count: number) => string
  to: string
  tone: Tone
  /** The records behind the number, as far as one list shows them. */
  names?: () => Promise<string[]>
}

const heldLots = async () =>
  (await data(api.GET('/api/lots', { params: { query: { status: 'ON_HOLD' } } }))).items.map((l) => l.lotNumber)
const nonconformitiesIn = (status: NonconformityStatus) => async () =>
  (await data(api.GET('/api/nonconformities', { params: { query: { status } } }))).items.map((n) =>
    t.home.inLot(ncNumber(n.number), n.lotNumber),
  )
const actionsToVerify = async () =>
  (await data(api.GET('/api/corrective-actions', { params: { query: { status: 'VERIFICATION' } } }))).items.map(
    (a) => `${caNumber(a.number)} ${a.title}`,
  )

/** Only what someone has to act on, the most urgent first, each with the list where to do it. */
function Attention() {
  const can = useCan()
  const summary = useQuery({ queryKey: ['summary'], queryFn: () => data(api.GET('/api/reports/summary')) })
  return (
    <Panel title={t.home.attention}>
      <Loaded query={summary}>
        {(s) => {
          const matters: Matter[] = [
            {
              count: s.decisionsNeeded,
              what: t.home.decisions,
              to: '/nonconformities?status=OPEN',
              tone: 'stop',
              names: nonconformitiesIn('OPEN'),
            },
            {
              count: s.overdueTasks,
              what: t.home.overdue,
              to: '/corrective-actions?status=NOT_CLOSED',
              tone: 'stop',
            },
            {
              count: s.awaitingApproval,
              what: can.approve ? t.home.approvals : t.home.forManager,
              to: '/nonconformities?status=AWAITING_APPROVAL',
              tone: 'wait',
              names: nonconformitiesIn('AWAITING_APPROVAL'),
            },
            {
              count: s.lotsOnHold,
              what: t.home.onHold,
              to: '/lots?status=ON_HOLD',
              tone: 'wait',
              names: heldLots,
            },
            {
              count: s.actionsToVerify,
              what: t.home.verifications,
              to: '/corrective-actions?status=VERIFICATION',
              tone: 'wait',
              names: actionsToVerify,
            },
            {
              count: s.beingCarriedOut,
              what: t.home.carriedOut,
              to: '/nonconformities?status=IN_PROGRESS',
              tone: 'plain',
              names: nonconformitiesIn('IN_PROGRESS'),
            },
          ]
          const waiting = matters.filter(({ count }) => count > 0)
          if (waiting.length === 0) return <Empty>{t.home.nothing}</Empty>
          return (
            <ul className="-mx-3 divide-y divide-line">
              {waiting.map((matter) => (
                <Row key={matter.to} matter={matter} />
              ))}
            </ul>
          )
        }}
      </Loaded>
    </Panel>
  )
}

function Row({ matter: { count, what, to, tone, names } }: { matter: Matter }) {
  // The number stands without the names. If they cannot be loaded, the list behind the link has them.
  const known = useQuery({
    queryKey: ['summary', 'names', to],
    queryFn: names ?? skipToken,
  })
  return (
    <li>
      <Link to={to} className="flex min-h-24 items-center gap-5 px-3 py-4 transition-colors hover:bg-paper">
        <span className={`reading min-w-14 text-[4rem] ${tone === 'stop' ? 'text-stop' : ''}`}>{count}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2.5 text-xl leading-snug font-medium">
            <span className={tones[tone]}>
              <Shape tone={tone} />
            </span>
            {what(count)}
          </span>
          {known.data && <span className="mt-0.5 block break-words text-muted">{firstOf(known.data, count)}</span>}
        </span>
        <Icon name="next" className="size-4.5 text-muted" />
      </Link>
    </li>
  )
}

/** "26-1, 26-2 and 3 more" */
export function firstOf(names: string[], total: number) {
  const shown = names.slice(0, names.length > 3 || total > 3 ? 2 : 3)
  const more = total - shown.length
  return more > 0 && shown.length > 0 ? t.home.andMore(shown.join(', '), more) : shown.join(', ')
}

function MyTasks() {
  const tasks = useQuery({ queryKey: ['my-tasks'], queryFn: () => data(api.GET('/api/my-tasks')) })
  return (
    <Panel title={t.home.tasks} plain={tasks.data?.length === 0}>
      <Loaded query={tasks}>
        {(items) =>
          items.length === 0 ? (
            <Empty>{t.home.noTasks}</Empty>
          ) : (
            <ul className="grid gap-4 py-4">
              {items.map((task) => (
                <li key={task.id}>
                  <TextLink to={`/corrective-actions/${task.actionId}`}>{task.description}</TextLink>
                  <p className="mt-0.5 text-sm text-muted">
                    <span className={task.overdue ? 'font-semibold text-stop' : ''}>
                      {t.home.due(formatDate(task.dueOn), task.overdue)}
                    </span>
                    , {t.home.forAction(`${caNumber(task.actionNumber)} ${task.actionTitle}`)}
                  </p>
                </li>
              ))}
            </ul>
          )
        }
      </Loaded>
    </Panel>
  )
}

function Waiting() {
  const lots = useQuery({
    queryKey: ['lots', 'waiting'],
    queryFn: () => data(api.GET('/api/lots', { params: { query: { status: 'PENDING' } } })),
  })
  return (
    <Panel title={t.home.pending} side={<TextLink to="/lots?status=PENDING">{t.home.allPending}</TextLink>}>
      <Loaded query={lots}>
        {(page) =>
          page.items.length === 0 ? (
            <Empty>{t.home.noPending}</Empty>
          ) : (
            <ul className="-mx-3 divide-y divide-line">
              {page.items.slice(0, 8).map((lot) => (
                <li
                  key={lot.id}
                  className="relative grid min-h-20 grid-cols-[1fr_auto] content-center gap-x-4 px-3 py-3 transition-colors hover:bg-paper"
                >
                  <span className="text-lg">
                    <TextLink row to={`/lots/${lot.id}`}>
                      {lot.lotNumber}
                    </TextLink>
                  </span>
                  <span className="text-right tabular-nums">{t.common.parts(lot.quantity)}</span>
                  <span className="min-w-0 text-sm break-words text-muted">
                    {lot.productCode} {lot.productName}
                  </span>
                  <span className="text-right text-sm text-muted">{formatDate(lot.producedOn)}</span>
                </li>
              ))}
            </ul>
          )
        }
      </Loaded>
    </Panel>
  )
}
