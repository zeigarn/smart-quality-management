import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { api, data } from '../api/client'
import { formatDate } from '../format'
import { caNumber } from '../labels'
import { useCan, useMe } from '../session'
import { buttonClass } from '../ui/form'
import { DataTable, Empty, Loaded, PageTitle, Panel, TextLink } from '../ui/layout'

export function HomePage() {
  const me = useMe()
  const can = useCan()
  return (
    <>
      <PageTitle title="Today" above={me.fullName}>
        <Link to="/lots/new" className={buttonClass()}>
          New lot
        </Link>
      </PageTitle>
      <div className="grid items-start gap-5 lg:grid-cols-2">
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
            [s.overdueTasks, 'task is overdue', 'tasks are overdue', '/corrective-actions?status=IN_PROGRESS'],
            [
              s.actionsToVerify,
              'corrective action waits for verification',
              'corrective actions wait for verification',
              '/corrective-actions?status=VERIFICATION',
            ],
          ]
          return (
            <ul className="divide-y divide-line">
              {lines.map(([count, one, many, to]) => (
                <li key={to}>
                  <Link to={to} className="flex items-baseline gap-3 py-2 hover:bg-wash/60">
                    <span
                      className={`w-10 text-right text-xl font-bold tabular-nums ${count === 0 ? 'text-muted' : 'text-steel'}`}
                    >
                      {count}
                    </span>
                    <span className={count === 0 ? 'text-muted' : ''}>{count === 1 ? one : many}</span>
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
            <ul className="divide-y divide-line">
              {items.map((task) => (
                <li key={task.id} className="py-2">
                  <TextLink to={`/corrective-actions/${task.actionId}`}>{task.description}</TextLink>
                  <p className="text-sm text-muted">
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
                    cell: (lot) => <TextLink to={`/lots/${lot.id}`}>{lot.lotNumber}</TextLink>,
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
