import { skipToken, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { api, data } from '../api/client'
import { formatDate } from '../format'
import { caNumber, ncNumber, type NonconformityStatus } from '../labels'
import { useCan } from '../session'
import { buttonClass } from '../ui/form'
import { Icon } from '../ui/icons'
import { Empty, Loaded, PageTitle, Panel, TextLink } from '../ui/layout'
import { Shape, tones, type Tone } from '../ui/tag'

const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

export function HomePage() {
  const can = useCan()
  return (
    <>
      <PageTitle title="Today" above={weekday.format(new Date())}>
        <Link to="/lots/new" className={buttonClass()}>
          New lot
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
  one: string
  many: string
  to: string
  tone: Tone
  /** The records behind the number, as far as one list shows them. */
  names?: () => Promise<string[]>
}

const heldLots = async () =>
  (await data(api.GET('/api/lots', { params: { query: { status: 'ON_HOLD' } } }))).items.map((l) => l.lotNumber)
const nonconformitiesIn = (status: NonconformityStatus) => async () =>
  (await data(api.GET('/api/nonconformities', { params: { query: { status } } }))).items.map(
    (n) => `${ncNumber(n.number)} in lot ${n.lotNumber}`,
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
    <Panel title="Needs attention">
      <Loaded query={summary}>
        {(s) => {
          const matters: Matter[] = [
            {
              count: s.decisionsNeeded,
              one: 'nonconformity needs a decision',
              many: 'nonconformities need a decision',
              to: '/nonconformities?status=OPEN',
              tone: 'stop',
              names: nonconformitiesIn('OPEN'),
            },
            {
              count: s.overdueTasks,
              one: 'task is overdue',
              many: 'tasks are overdue',
              to: '/corrective-actions?status=NOT_CLOSED',
              tone: 'stop',
            },
            {
              count: s.awaitingApproval,
              one: can.approve ? 'decision waits for approval' : 'decision waits for a manager',
              many: can.approve ? 'decisions wait for approval' : 'decisions wait for a manager',
              to: '/nonconformities?status=AWAITING_APPROVAL',
              tone: 'wait',
              names: nonconformitiesIn('AWAITING_APPROVAL'),
            },
            {
              count: s.lotsOnHold,
              one: 'lot is on hold',
              many: 'lots are on hold',
              to: '/lots?status=ON_HOLD',
              tone: 'wait',
              names: heldLots,
            },
            {
              count: s.actionsToVerify,
              one: 'corrective action waits for verification',
              many: 'corrective actions wait for verification',
              to: '/corrective-actions?status=VERIFICATION',
              tone: 'wait',
              names: actionsToVerify,
            },
            {
              count: s.beingCarriedOut,
              one: 'decision is being carried out',
              many: 'decisions are being carried out',
              to: '/nonconformities?status=IN_PROGRESS',
              tone: 'plain',
              names: nonconformitiesIn('IN_PROGRESS'),
            },
          ]
          const waiting = matters.filter(({ count }) => count > 0)
          if (waiting.length === 0) return <Empty>Nothing waits for you. Every decision is made and carried out.</Empty>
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

function Row({ matter: { count, one, many, to, tone, names } }: { matter: Matter }) {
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
            {count === 1 ? one : many}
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
  return shown.join(', ') + (more > 0 && shown.length > 0 ? ` and ${more} more` : '')
}

function MyTasks() {
  const tasks = useQuery({ queryKey: ['my-tasks'], queryFn: () => data(api.GET('/api/my-tasks')) })
  return (
    <Panel title="My tasks" plain={tasks.data?.length === 0}>
      <Loaded query={tasks}>
        {(items) =>
          items.length === 0 ? (
            <Empty>You have no open tasks.</Empty>
          ) : (
            <ul className="grid gap-4 py-4">
              {items.map((task) => (
                <li key={task.id}>
                  <TextLink to={`/corrective-actions/${task.actionId}`}>{task.description}</TextLink>
                  <p className="mt-0.5 text-sm text-muted">
                    <span className={task.overdue ? 'font-semibold text-stop' : ''}>
                      {task.overdue ? 'Overdue since' : 'Due on'} {formatDate(task.dueOn)}
                    </span>
                    , for {caNumber(task.actionNumber)} {task.actionTitle}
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
    <Panel title="Pending lots" side={<TextLink to="/lots?status=PENDING">All pending lots</TextLink>}>
      <Loaded query={lots}>
        {(page) =>
          page.items.length === 0 ? (
            <Empty>Every lot is released, rejected or on hold.</Empty>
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
                  <span className="text-right tabular-nums">{lot.quantity} parts</span>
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
