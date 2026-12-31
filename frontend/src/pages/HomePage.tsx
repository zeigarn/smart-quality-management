import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { api, data } from '../api/client'
import { formatDate } from '../format'
import { caNumber } from '../labels'
import { useCan } from '../session'
import { buttonClass } from '../ui/form'
import { Icon } from '../ui/icons'
import { DataTable, Empty, Loaded, PageTitle, Panel, TextLink } from '../ui/layout'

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
      <div className="grid items-start gap-9 lg:grid-cols-[3fr_2fr] lg:gap-x-10">
        {can.decide && <Attention />}
        <MyTasks />
        <Waiting />
      </div>
    </>
  )
}

/** Only what someone has to act on, each with the list where to do it. */
function Attention() {
  const can = useCan()
  const summary = useQuery({ queryKey: ['summary'], queryFn: () => data(api.GET('/api/reports/summary')) })
  return (
    <Panel title="Needs attention">
      <Loaded query={summary}>
        {(s) => {
          const lines: [number, string, string, string][] = [
            [
              s.decisionsNeeded,
              'nonconformity needs a decision',
              'nonconformities need a decision',
              '/nonconformities?status=OPEN',
            ],
            [
              s.awaitingApproval,
              can.approve ? 'decision waits for approval' : 'decision waits for a manager',
              can.approve ? 'decisions wait for approval' : 'decisions wait for a manager',
              '/nonconformities?status=AWAITING_APPROVAL',
            ],
            [
              s.beingCarriedOut,
              'decision is being carried out',
              'decisions are being carried out',
              '/nonconformities?status=IN_PROGRESS',
            ],
            [s.lotsOnHold, 'lot is on hold', 'lots are on hold', '/lots?status=ON_HOLD'],
            [s.overdueTasks, 'task is overdue', 'tasks are overdue', '/corrective-actions?status=NOT_CLOSED'],
            [
              s.actionsToVerify,
              'corrective action waits for verification',
              'corrective actions wait for verification',
              '/corrective-actions?status=VERIFICATION',
            ],
          ]
          const waiting = lines.filter(([count]) => count > 0)
          if (waiting.length === 0) return <Empty>Nothing waits for you. Every decision is made and carried out.</Empty>
          return (
            <ul className="-mx-5 -my-5 divide-y divide-line sm:-mx-6 sm:-my-6">
              {waiting.map(([count, one, many, to]) => (
                <li key={to}>
                  <Link
                    to={to}
                    className="flex min-h-16 items-center gap-4 px-5 transition-colors hover:bg-ground/70 sm:px-6"
                  >
                    <span className="min-w-5 text-right text-[1.75rem] leading-none font-semibold tracking-tight text-accent tabular-nums">
                      {count}
                    </span>
                    <span className="flex-1 text-base font-medium">{count === 1 ? one : many}</span>
                    <Icon name="next" className="size-4.5 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          )
        }}
      </Loaded>
    </Panel>
  )
}

function MyTasks() {
  const tasks = useQuery({ queryKey: ['my-tasks'], queryFn: () => data(api.GET('/api/my-tasks')) })
  return (
    <Panel title="My tasks">
      <Loaded query={tasks}>
        {(items) =>
          items.length === 0 ? (
            <Empty>You have no open tasks.</Empty>
          ) : (
            <ul className="grid gap-4">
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
    <div className="lg:col-span-2">
      <Panel title="Pending lots" side={<TextLink to="/lots?status=PENDING">All pending lots</TextLink>}>
        <Loaded query={lots}>
          {(page) =>
            page.items.length === 0 ? (
              <Empty>Every lot is released, rejected or on hold.</Empty>
            ) : (
              <DataTable
                caption="Pending lots"
                rows={page.items.slice(0, 8)}
                rowKey={(lot) => lot.id}
                columns={[
                  {
                    name: 'Lot',
                    oneLine: true,
                    cell: (lot) => (
                      <TextLink row to={`/lots/${lot.id}`}>
                        {lot.lotNumber}
                      </TextLink>
                    ),
                  },
                  { name: 'Product', cell: (lot) => `${lot.productCode} ${lot.productName}` },
                  { name: 'Produced', oneLine: true, cell: (lot) => formatDate(lot.producedOn) },
                  { name: 'Quantity', number: true, cell: (lot) => lot.quantity },
                ]}
              />
            )
          }
        </Loaded>
      </Panel>
    </div>
  )
}
