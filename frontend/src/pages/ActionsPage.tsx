import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { api, data } from '../api/client'
import { formatDate } from '../format'
import { actionStatuses, caNumber, type ActionStatus } from '../labels'
import { useCan } from '../session'
import { ActionFields } from '../ui/ActionFields'
import { Button, Form } from '../ui/form'
import {
  DataTable,
  FilterBar,
  Loaded,
  NoMatch,
  PageTitle,
  Pages,
  Panel,
  Search,
  StatusFilter,
  TextLink,
  useFilters,
} from '../ui/layout'
import { Sheet } from '../ui/sheet'
import { ActionTag } from '../ui/tag'
import { useRefresh } from './queries'

/** Not a status, but all of them except the last. */
const NOT_CLOSED = 'NOT_CLOSED'

export function ActionsPage() {
  const filters = useFilters()
  const can = useCan()
  const [opening, setOpening] = useState(false)
  const status = filters.get('status')
  const query = {
    q: filters.get('q'),
    status: (status && status !== NOT_CLOSED ? status : undefined) as ActionStatus | undefined,
    open: status === NOT_CLOSED,
    page: filters.page,
  }
  const list = useQuery({
    queryKey: ['actions', query],
    queryFn: () => data(api.GET('/api/corrective-actions', { params: { query } })),
    placeholderData: keepPreviousData,
  })
  return (
    <>
      <PageTitle title="Corrective actions">
        {can.decide && <Button onClick={() => setOpening(true)}>New corrective action</Button>}
      </PageTitle>
      {opening && <OpenAction onClose={() => setOpening(false)} />}
      <FilterBar>
        <Search filters={filters} placeholder="Number or title" />
        <StatusFilter filters={filters} labels={{ [NOT_CLOSED]: 'Not closed', ...actionStatuses }} />
      </FilterBar>
      <Panel>
        <Loaded query={list}>
          {(page) => (
            <>
              {page.items.length === 0 ? (
                <NoMatch filters={filters}>No corrective actions yet.</NoMatch>
              ) : (
                <DataTable
                  caption="Corrective actions"
                  rows={page.items}
                  rowKey={(a) => a.id}
                  columns={[
                    {
                      name: 'Number',
                      oneLine: true,
                      cell: (a) => (
                        <TextLink row to={`/corrective-actions/${a.id}`}>
                          {caNumber(a.number)}
                        </TextLink>
                      ),
                    },
                    { name: 'Title', cell: (a) => a.title },
                    { name: 'Owner', cell: (a) => a.ownerName },
                    { name: 'Open tasks', number: true, cell: (a) => a.openTasks },
                    {
                      name: 'Next due',
                      oneLine: true,
                      cell: (a) =>
                        a.nextDueOn && (
                          <span className={a.overdue ? 'font-semibold text-stop' : ''}>
                            {formatDate(a.nextDueOn)}
                            {a.overdue && ', overdue'}
                          </span>
                        ),
                    },
                    { name: 'Status', cell: (a) => <ActionTag status={a.status} /> },
                  ]}
                />
              )}
              <Pages {...page} onChange={(n) => filters.set('page', n ? String(n) : '')} />
            </>
          )}
        </Loaded>
      </Panel>
    </>
  )
}

function OpenAction({ onClose }: { onClose: () => void }) {
  const refresh = useRefresh()
  const navigate = useNavigate()
  return (
    <Sheet title="New corrective action" onClose={onClose}>
      <Form
        submit="Open corrective action"
        done="Corrective action opened"
        onSubmit={async (values) => {
          const body = { title: values.text('title'), ownerId: values.choice('ownerId') }
          const action = await data(api.POST('/api/corrective-actions', { body }))
          await refresh()
          await navigate(`/corrective-actions/${action.id}`)
        }}
      >
        <ActionFields />
      </Form>
    </Sheet>
  )
}
