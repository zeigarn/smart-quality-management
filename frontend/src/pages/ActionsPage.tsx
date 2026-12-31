import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { api, data } from '../api/client'
import { formatDate } from '../format'
import { caNumber, type ActionStatus } from '../labels'
import { t } from '../language'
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
      <PageTitle title={t.app.actions}>
        {can.decide && <Button onClick={() => setOpening(true)}>{t.actions.new}</Button>}
      </PageTitle>
      {opening && <OpenAction onClose={() => setOpening(false)} />}
      <FilterBar>
        <Search filters={filters} placeholder={t.actions.search} />
        <StatusFilter filters={filters} labels={{ [NOT_CLOSED]: t.actions.notClosed, ...t.actionStatuses }} />
      </FilterBar>
      <Panel>
        <Loaded query={list}>
          {(page) => (
            <>
              {page.items.length === 0 ? (
                <NoMatch filters={filters}>{t.actions.none}</NoMatch>
              ) : (
                <DataTable
                  caption={t.app.actions}
                  rows={page.items}
                  rowKey={(a) => a.id}
                  columns={[
                    {
                      name: t.common.number,
                      oneLine: true,
                      cell: (a) => (
                        <TextLink row to={`/corrective-actions/${a.id}`}>
                          {caNumber(a.number)}
                        </TextLink>
                      ),
                    },
                    { name: t.common.title, cell: (a) => a.title },
                    { name: t.common.owner, cell: (a) => a.ownerName },
                    { name: t.actions.openTasks, number: true, cell: (a) => a.openTasks },
                    {
                      name: t.actions.nextDue,
                      oneLine: true,
                      cell: (a) =>
                        a.nextDueOn && (
                          <span className={a.overdue ? 'font-semibold text-stop' : ''}>
                            {formatDate(a.nextDueOn)}
                            {a.overdue && t.actions.overdue}
                          </span>
                        ),
                    },
                    { name: t.common.status, cell: (a) => <ActionTag status={a.status} /> },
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
    <Sheet title={t.actions.new} onClose={onClose}>
      <Form
        submit={t.actions.open}
        done={t.actions.opened}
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
