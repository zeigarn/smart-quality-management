import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { api, data } from '../api/client'
import { formatDate } from '../format'
import { actionStatuses, caNumber, type ActionStatus } from '../labels'
import { useCan, useMe } from '../session'
import { Button, Form, Input, options, Select } from '../ui/form'
import { DataTable, FilterBar, Loaded, NoMatch, PageTitle, Pages, Panel, TextLink, useFilters } from '../ui/layout'
import { ActionTag } from '../ui/tag'
import { usePeople, useRefresh } from './queries'

export function ActionsPage() {
  const filters = useFilters()
  const can = useCan()
  const [opening, setOpening] = useState(false)
  const query = {
    q: filters.get('q'),
    status: (filters.get('status') || undefined) as ActionStatus | undefined,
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
        {can.decide && !opening && <Button onClick={() => setOpening(true)}>New corrective action</Button>}
      </PageTitle>
      {opening && <OpenAction onCancel={() => setOpening(false)} />}
      <FilterBar>
        <Input
          label="Search"
          name="q"
          type="search"
          placeholder="Number or title"
          value={query.q}
          onChange={(e) => filters.set('q', e.target.value)}
        />
        <Select
          label="Status"
          name="status"
          value={filters.get('status')}
          onChange={(e) => filters.set('status', e.target.value)}
        >
          <option value="">All</option>
          {options(actionStatuses)}
        </Select>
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
                      cell: (a) => <TextLink to={`/corrective-actions/${a.id}`}>{caNumber(a.number)}</TextLink>,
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

function OpenAction({ onCancel }: { onCancel: () => void }) {
  const me = useMe()
  const people = usePeople()
  const refresh = useRefresh()
  const navigate = useNavigate()
  return (
    <div className="mb-5 max-w-xl">
      <Panel title="New corrective action">
        <Form
          submit="Open corrective action"
          onCancel={onCancel}
          onSubmit={async (values) => {
            const body = { title: values.text('title'), ownerId: values.text('ownerId') }
            const action = await data(api.POST('/api/corrective-actions', { body }))
            await refresh()
            await navigate(`/corrective-actions/${action.id}`)
          }}
        >
          <Input label="Title" name="title" hint="What should not happen again?" />
          <Select
            label="Owner"
            name="ownerId"
            key={people.isSuccess ? 'ready' : 'loading'}
            defaultValue={me.id}
            hint="Someone else verifies the result."
          >
            {people.data
              ?.filter((p) => p.role !== 'OPERATOR')
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName}
                </option>
              ))}
          </Select>
        </Form>
      </Panel>
    </div>
  )
}
