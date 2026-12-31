import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useParams } from 'react-router'
import { api, data, type Schemas } from '../api/client'
import { formatLimits, formatTime, parseNumber } from '../format'
import { ncNumber } from '../labels'
import { useCan } from '../session'
import { Button, ErrorMessage, Form, TextArea, useSubmit } from '../ui/form'
import { Gauge, isWithin } from '../ui/gauge'
import { Facts, Loaded, PageTitle, Panel, TextLink } from '../ui/layout'
import { readReport, ReportFields } from '../ui/ReportFields'
import { InspectionTag } from '../ui/tag'
import { useRefresh } from './queries'

type Inspection = Schemas['InspectionView']
type Characteristic = Schemas['CharacteristicDetails']
/** What stands in the fields, by characteristic and sample. "yes" and "no" for the checks without a number. */
type Entries = Record<string, string>

const place = (characteristicId: string, sampleNo: number) => `${characteristicId}/${sampleNo}`
const samples = (c: Characteristic) => Array.from({ length: c.sampleSize }, (_, i) => i + 1)

export function InspectionPage() {
  const id = useParams().id ?? ''
  const inspection = useQuery({
    queryKey: ['inspections', id],
    queryFn: () => data(api.GET('/api/inspections/{id}', { params: { path: { id } } })),
    // New data must not replace what someone is typing. The page asks for it after its own changes.
    refetchOnWindowFocus: false,
  })
  return (
    <Loaded query={inspection}>
      {(value) => (
        <>
          <PageTitle
            title={`Inspection of lot ${value.summary.lotNumber}`}
            above={<TextLink to={`/lots/${value.summary.lotId}`}>Lot {value.summary.lotNumber}</TextLink>}
          >
            <InspectionTag status={value.summary.status} result={value.summary.result} large />
          </PageTitle>
          {value.summary.status === 'IN_PROGRESS' ? (
            <Measuring key={value.summary.id} inspection={value} />
          ) : (
            <Finished inspection={value} />
          )}
        </>
      )}
    </Loaded>
  )
}

function Finished({ inspection: { summary, plan, measurements } }: { inspection: Inspection }) {
  return (
    <div className="grid gap-5">
      <Panel>
        <Facts
          items={[
            ['Product', `${summary.productCode} ${summary.productName}`],
            ['Plan', `Revision ${plan.revision}`],
            ['Started', `${formatTime(summary.startedAt)} by ${summary.startedByName}`],
            ['Finished', summary.finishedAt && `${formatTime(summary.finishedAt)} by ${summary.finishedByName}`],
            ['Reason for the cancellation', summary.cancelReason],
            [
              'Nonconformity',
              summary.nonconformityId && summary.nonconformityNumber && (
                <TextLink to={`/nonconformities/${summary.nonconformityId}`}>
                  {ncNumber(summary.nonconformityNumber)}
                </TextLink>
              ),
            ],
          ]}
        />
      </Panel>
      {plan.characteristics.map((c) => (
        <Panel key={c.id} title={c.name} side={<span className="text-muted">{formatLimits(c)}</span>}>
          <ol className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4 lg:grid-cols-6">
            {samples(c).map((sampleNo) => {
              const m = measurements.find((x) => x.characteristicId === c.id && x.sampleNo === sampleNo)
              return (
                <li key={sampleNo}>
                  <p className="flex justify-between gap-2 tabular-nums">
                    <span className="text-muted">{sampleNo}</span>
                    <span className={m && !m.conforming ? 'font-bold text-stop' : 'font-medium'}>
                      {m ? (m.numericValue ?? (m.attributeOk ? 'OK' : 'Not OK')) : 'No value'}
                    </span>
                  </p>
                  {c.kind === 'NUMERIC' && <Gauge value={m?.numericValue ?? null} limits={c} />}
                  {m && !m.conforming && <p className="text-sm text-stop">Does not conform</p>}
                </li>
              )
            })}
          </ol>
        </Panel>
      ))}
    </div>
  )
}

function toEntries(inspection: Inspection): Entries {
  return Object.fromEntries(
    inspection.measurements.map((m) => [
      place(m.characteristicId, m.sampleNo),
      m.numericValue !== null ? String(m.numericValue) : m.attributeOk ? 'yes' : 'no',
    ]),
  )
}

type Judgement = 'empty' | 'unreadable' | 'conforms' | 'fails'

export function judge(c: Characteristic, text: string): Judgement {
  if (text.trim() === '') return 'empty'
  if (c.kind === 'ATTRIBUTE') return text === 'yes' ? 'conforms' : 'fails'
  const number = parseNumber(text)
  if (number === null) return 'unreadable'
  return isWithin(number, c) ? 'conforms' : 'fails'
}

function Measuring({ inspection }: { inspection: Inspection }) {
  const { summary, plan } = inspection
  const client = useQueryClient()
  const refresh = useRefresh()
  const can = useCan()
  const [entries, setEntries] = useState(() => toEntries(inspection))
  const [step, setStep] = useState<'measuring' | 'describing' | 'cancelling'>('measuring')
  const { error, pending, run } = useSubmit()
  const grid = useRef<HTMLDivElement>(null)

  const all = plan.characteristics.flatMap((c) =>
    samples(c).map((n) => ({
      c,
      n,
      text: entries[place(c.id, n)] ?? '',
      judgement: judge(c, entries[place(c.id, n)] ?? ''),
    })),
  )
  const count = (j: Judgement) => all.filter((x) => x.judgement === j).length
  const failing = count('fails')
  const missing = count('empty') + count('unreadable')
  const saved = JSON.stringify(toEntries(inspection)) === JSON.stringify(cleaned(entries))

  useEffect(() => {
    if (saved) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [saved])

  const params = { path: { id: summary.id } }

  async function save() {
    const measurements = all
      .filter((x) => x.judgement === 'conforms' || x.judgement === 'fails')
      .map(({ c, n, text }) => ({
        characteristicId: c.id,
        sampleNo: n,
        numericValue: c.kind === 'NUMERIC' ? parseNumber(text) : null,
        attributeOk: c.kind === 'ATTRIBUTE' ? text === 'yes' : null,
      }))
    const result = await data(
      api.PUT('/api/inspections/{id}/measurements', { params, body: { measurements, version: summary.version } }),
    )
    client.setQueryData(['inspections', summary.id], result)
    return result.summary.version
  }

  async function complete(nonconformity: Schemas['NonconformityReport'] | null) {
    const version = saved ? summary.version : await save()
    await data(api.POST('/api/inspections/{id}/complete', { params, body: { nonconformity, version } }))
    await refresh()
  }

  /** Enter goes to the next field, so a row of measurements needs no mouse. */
  function next(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return
    event.preventDefault()
    const fields = [...(grid.current?.querySelectorAll('input') ?? [])]
    fields[fields.indexOf(event.target) + 1]?.focus()
  }

  return (
    <>
      <p className="mb-4 text-muted">
        {summary.productCode} {summary.productName}, plan revision {plan.revision}, started by {summary.startedByName}
      </p>
      <div ref={grid} onKeyDown={next} className="grid gap-4">
        {plan.characteristics.map((c) => (
          <Panel key={c.id} title={c.name} side={<span className="font-medium">{formatLimits(c)}</span>}>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3 lg:grid-cols-5">
              {samples(c).map((n) => (
                <Sample
                  key={n}
                  characteristic={c}
                  sampleNo={n}
                  text={entries[place(c.id, n)] ?? ''}
                  onChange={(text) => setEntries((old) => ({ ...old, [place(c.id, n)]: text }))}
                />
              ))}
            </div>
          </Panel>
        ))}
      </div>

      {step === 'describing' && (
        <div className="mt-5">
          <Panel title="Describe the nonconformity">
            <p className="mb-4">
              {failing === 1 ? '1 value does' : `${failing} values do`} not conform. Completing the inspection rejects
              the lot and puts it on hold.
            </p>
            <Form
              submit="Reject lot and complete"
              onCancel={() => setStep('measuring')}
              onSubmit={(values) => complete(readReport(values))}
            >
              <ReportFields quantity={summary.lotQuantity} />
            </Form>
          </Panel>
        </div>
      )}
      {step === 'cancelling' && (
        <div className="mt-5">
          <Panel title="Cancel this inspection">
            <Form
              submit="Cancel inspection"
              look="danger"
              onCancel={() => setStep('measuring')}
              onSubmit={async (values) => {
                const body = { reason: values.text('reason'), version: summary.version }
                await data(api.POST('/api/inspections/{id}/cancel', { params, body }))
                await refresh()
              }}
            >
              <p>For an inspection that was started by mistake. Its values then count for nothing.</p>
              <TextArea label="Reason" name="reason" />
            </Form>
          </Panel>
        </div>
      )}
      {step === 'measuring' && (
        <div className="sticky bottom-0 -mx-4 mt-5 border-t border-line bg-paper px-4 py-3 sm:mx-0 sm:rounded-t-md sm:border-x">
          <ErrorMessage error={error} />
          {error?.code === 'stale' && (
            <Button
              look="secondary"
              className="my-2"
              onClick={() =>
                void run(async () => {
                  const fresh = await data(api.GET('/api/inspections/{id}', { params }))
                  client.setQueryData(['inspections', summary.id], fresh)
                  setEntries(toEntries(fresh))
                })
              }
            >
              Load the current values
            </Button>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p role="status" className="tabular-nums">
              {all.length - missing} of {all.length} values
              {failing > 0 && <span className="font-semibold text-stop">, {failing} outside the limits</span>}
              {saved ? '' : ', not saved yet'}
            </p>
            <div className="flex flex-wrap gap-2">
              {can.decide && (
                <Button look="danger" onClick={() => setStep('cancelling')}>
                  Cancel inspection
                </Button>
              )}
              <Button look="secondary" disabled={pending || saved} onClick={() => void run(save)}>
                Save
              </Button>
              <Button
                disabled={pending || missing > 0}
                onClick={() => (failing > 0 ? setStep('describing') : void run(() => complete(null)))}
              >
                Complete
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

/** Like the saved values: without empty fields, and "20,0" as the number it means. */
function cleaned(entries: Entries): Entries {
  return Object.fromEntries(
    Object.entries(entries)
      .filter(([, text]) => text.trim() !== '')
      .map(([key, text]) => {
        const number = parseNumber(text)
        return [key, number === null ? text : String(number)]
      }),
  )
}

function Sample({
  characteristic: c,
  sampleNo,
  text,
  onChange,
}: {
  characteristic: Characteristic
  sampleNo: number
  text: string
  onChange: (text: string) => void
}) {
  const judgement = judge(c, text)
  const label = `${c.name}, sample ${sampleNo}`
  const id = `m-${c.id}-${sampleNo}`
  const verdict = { empty: '', unreadable: 'Not a number', conforms: 'OK', fails: 'Outside the limits' }[judgement]

  if (c.kind === 'ATTRIBUTE') {
    return (
      <fieldset>
        <legend className="mb-1 text-sm text-muted">Sample {sampleNo}</legend>
        <div className="grid grid-cols-2 overflow-hidden rounded border border-field">
          {(['yes', 'no'] as const).map((value) => (
            <label
              key={value}
              className={`relative flex min-h-11 cursor-pointer items-center justify-center text-center font-semibold has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-steel ${
                text !== value ? 'bg-paper' : value === 'yes' ? 'bg-go-wash text-go' : 'bg-stop-wash text-stop'
              }`}
            >
              <input
                type="radio"
                className="absolute inset-0 cursor-pointer opacity-0"
                name={id}
                aria-label={`${label}: ${value === 'yes' ? 'OK' : 'Not OK'}`}
                checked={text === value}
                onChange={() => onChange(value)}
              />
              {value === 'yes' ? 'OK' : 'Not OK'}
            </label>
          ))}
        </div>
      </fieldset>
    )
  }
  return (
    <div>
      <label htmlFor={id} className="mb-1 flex justify-between gap-2 text-sm text-muted">
        <span aria-hidden="true">Sample {sampleNo}</span>
        <span className="sr-only">{label}</span>
      </label>
      <input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        value={text}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={judgement === 'fails' || judgement === 'unreadable' || undefined}
        aria-describedby={`${id}-verdict`}
        className={`min-h-11 w-full rounded border px-3 text-lg font-semibold tabular-nums ${
          judgement === 'fails' || judgement === 'unreadable' ? 'border-2 border-stop text-stop' : 'border-field'
        }`}
      />
      <Gauge value={judgement === 'empty' ? null : parseNumber(text)} limits={c} />
      <p
        id={`${id}-verdict`}
        className={`mt-0.5 min-h-5 text-sm ${judgement === 'conforms' ? 'text-go' : 'font-medium text-stop'}`}
      >
        {verdict}
      </p>
    </div>
  )
}
