import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useParams } from 'react-router'
import { api, ApiError, data, type Schemas } from '../api/client'
import { formatExcess, formatLimits, parseNumber } from '../format'
import { ncNumber } from '../labels'
import { useCan, useMe } from '../session'
import { Button, ErrorMessage, Form, TextArea, useSubmit } from '../ui/form'
import { Gauge, isWithin } from '../ui/gauge'
import { History } from '../ui/History'
import { BackLink, Facts, Loaded, PageTitle, Panel, Signed, TextLink } from '../ui/layout'
import { useNotify } from '../ui/notice'
import { readReport, ReportFields } from '../ui/ReportFields'
import { Sheet } from '../ui/sheet'
import { InspectionTag } from '../ui/tag'
import { changes, merge, readDraft, same, writeDraft, type Draft, type Entries } from './draft'
import { useRefresh } from './queries'

type Inspection = Schemas['InspectionView']
type Characteristic = Schemas['CharacteristicDetails']

const place = (characteristicId: string, sampleNo: number) => `${characteristicId}/${sampleNo}`
const samples = (c: Characteristic) => Array.from({ length: c.sampleSize }, (_, i) => i + 1)

export function InspectionPage() {
  const id = useParams().id ?? ''
  const inspection = useQuery({
    queryKey: ['inspections', id],
    queryFn: () => data(api.GET('/api/inspections/{id}', { params: { path: { id } } })),
    // Someone may be measuring on another device, so this page never starts with values from before.
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  return (
    <Loaded query={inspection}>
      {(value) => (
        <>
          <PageTitle
            title={`Inspection of lot ${value.summary.lotNumber}`}
            above={<BackLink to={`/lots/${value.summary.lotId}`}>Lot {value.summary.lotNumber}</BackLink>}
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

function Finished({ inspection }: { inspection: Inspection }) {
  const { summary, plan, measurements } = inspection
  return (
    <div className="grid gap-8">
      <NotSaved inspection={inspection} />
      <Panel plain>
        <Facts
          items={[
            ['Product', `${summary.productCode} ${summary.productName}`],
            ['Plan', `Revision ${plan.revision}`],
            ['Started', <Signed at={summary.startedAt} by={summary.startedByName} />],
            ['Finished', summary.finishedAt && <Signed at={summary.finishedAt} by={summary.finishedByName} />],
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
          <ol className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4 lg:grid-cols-5">
            {samples(c).map((sampleNo) => {
              const m = measurements.find((x) => x.characteristicId === c.id && x.sampleNo === sampleNo)
              return (
                <li key={sampleNo}>
                  <p className="mb-1 flex items-baseline justify-between gap-2 tabular-nums">
                    <span className="text-muted">{sampleNo}</span>
                    <span className={`text-xl font-semibold ${m && !m.conforming ? 'text-stop' : ''}`}>
                      {m ? (m.numericValue ?? (m.attributeOk ? 'OK' : 'Not OK')) : 'No value'}
                    </span>
                  </p>
                  {c.kind === 'NUMERIC' && <Gauge value={m?.numericValue ?? null} limits={c} />}
                  {m && !m.conforming && (
                    <p className="mt-1 text-sm font-medium text-stop">
                      {(m.numericValue !== null && formatExcess(m.numericValue, c)) || 'Does not conform'}
                    </p>
                  )}
                </li>
              )
            })}
          </ol>
        </Panel>
      ))}
      <History entityId={summary.id} />
    </div>
  )
}

/** Someone else finished the inspection first. What this person had typed may not vanish without a word. */
function NotSaved({ inspection }: { inspection: Inspection }) {
  const me = useMe()
  const { id } = inspection.summary
  const [draft, setDraft] = useState(() => readDraft(id, me.id))
  const saved = toEntries(inspection)
  const lines = inspection.plan.characteristics.flatMap((c) =>
    samples(c).flatMap((n) => {
      const change = draft[place(c.id, n)]
      return change && !same(saved[place(c.id, n)], change.mine)
        ? [`${c.name}, sample ${n}: ${inWords(change.mine)}`]
        : []
    }),
  )
  if (lines.length === 0) return null
  return (
    <div role="alert" className="grid justify-items-start gap-3 rounded-2xl bg-hold-wash p-5 text-hold sm:p-6">
      <p className="font-medium">
        This inspection was finished before you saved these values, so they do not count. If one of them does not
        conform, report a defect on the lot.
      </p>
      <ul className="tabular-nums">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <Button
        look="secondary"
        onClick={() => {
          writeDraft(id, me.id, {})
          setDraft({})
        }}
      >
        Discard them
      </Button>
    </div>
  )
}

/** A value as it is shown outside its field. */
const inWords = (text: string) => ({ yes: 'OK', no: 'Not OK', '': 'no value' })[text.trim()] ?? text.trim()

function toEntries(inspection: Inspection): Entries {
  return Object.fromEntries(
    inspection.measurements.map((m) => [
      place(m.characteristicId, m.sampleNo),
      m.numericValue !== null ? String(m.numericValue) : m.attributeOk ? 'yes' : 'no',
    ]),
  )
}

type Judgement = 'empty' | 'unreadable' | 'conforms' | 'fails'

/** Why the server would not accept a number, or null. */
export function objection(text: string) {
  const number = parseNumber(text)
  if (number === null) return 'Not a number'
  if (/[.,]\d{5,}\s*$/.test(text)) return 'At most 4 decimals'
  return Math.abs(number) >= 1e8 ? 'Too large' : null
}

export function judge(c: Characteristic, text: string): Judgement {
  if (text.trim() === '') return 'empty'
  if (c.kind === 'ATTRIBUTE') return text === 'yes' ? 'conforms' : 'fails'
  if (objection(text)) return 'unreadable'
  return isWithin(Number(parseNumber(text)), c) ? 'conforms' : 'fails'
}

const isStale = (error: unknown) => error instanceof ApiError && error.code === 'stale'

function Measuring({ inspection }: { inspection: Inspection }) {
  const me = useMe()
  const client = useQueryClient()
  const refresh = useRefresh()
  const can = useCan()
  const notify = useNotify()
  /**
   * The saved state that the fields are based on. Every request names its version, and not that of newer data that the
   * page may have loaded in the meantime. Otherwise a save could remove what someone else has measured.
   */
  const [base, setBase] = useState(inspection)
  const { summary, plan } = base
  const [{ entries, conflicts }, setFields] = useState(() =>
    merge(summary.version, toEntries(base), readDraft(summary.id, me.id)),
  )
  const [step, setStep] = useState<'measuring' | 'describing' | 'cancelling'>('measuring')
  const [outdated, setOutdated] = useState(false)
  const { error, pending, run } = useSubmit()
  const grid = useRef<HTMLDivElement>(null)

  const all = plan.characteristics.flatMap((c) =>
    samples(c).map((n) => {
      const text = entries[place(c.id, n)] ?? ''
      return { c, n, text, judgement: judge(c, text) }
    }),
  )
  const count = (j: Judgement) => all.filter((x) => x.judgement === j).length
  const failing = count('fails')
  const missing = count('empty') + count('unreadable')
  const undecided = Object.keys(conflicts).length
  // A conflict keeps the value it started from, so leaving the page is no decision.
  const draftOf = (fields: { entries: Entries; conflicts: Draft }): Draft => ({
    ...changes(summary.version, toEntries(base), fields.entries),
    ...fields.conflicts,
  })
  const unsaved = draftOf({ entries, conflicts })
  const saved = Object.keys(unsaved).length === 0

  useEffect(() => writeDraft(summary.id, me.id, unsaved))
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
    const body = { measurements, version: summary.version }
    const result = await data(api.PUT('/api/inspections/{id}/measurements', { params, body }))
    setBase(result)
    return result.summary.version
  }

  async function complete(nonconformity: Schemas['NonconformityReport'] | null) {
    try {
      const version = saved ? summary.version : await save()
      await data(api.POST('/api/inspections/{id}/complete', { params, body: { nonconformity, version } }))
    } catch (e) {
      // The values have to be looked at again before anyone completes this.
      if (isStale(e)) {
        setStep('measuring')
        setOutdated(true)
      }
      throw e
    }
    await refresh()
  }

  /** The values of the others, together with the own ones that are not saved. */
  async function load() {
    const fresh = await data(api.GET('/api/inspections/{id}', { params }))
    client.setQueryData(['inspections', summary.id], fresh)
    setBase(fresh)
    // With what stands in the fields now, because someone may have typed while the values were on their way.
    setFields((now) => merge(fresh.summary.version, toEntries(fresh), draftOf(now)))
    setOutdated(false)
  }

  const enter = (at: string, text: string) => setFields((old) => ({ ...old, entries: { ...old.entries, [at]: text } }))

  function decide(at: string, text: string) {
    setFields((old) => ({
      entries: { ...old.entries, [at]: text },
      conflicts: Object.fromEntries(Object.entries(old.conflicts).filter(([other]) => other !== at)),
    }))
  }

  /** Enter goes to the next field, so a row of measurements needs no mouse. */
  function next(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return
    event.preventDefault()
    const fields = [...(grid.current?.querySelectorAll('input') ?? [])]
    fields[fields.indexOf(event.target) + 1]?.focus()
  }

  const close = () => setStep('measuring')
  return (
    <>
      <p className="-mt-4 mb-8 text-muted">
        {summary.productCode} {summary.productName}, plan revision {plan.revision}, started by {summary.startedByName}
      </p>
      <div ref={grid} onKeyDown={next} className="grid gap-8">
        {plan.characteristics.map((c) => (
          <Panel key={c.id} title={c.name} side={<span className="font-medium text-muted">{formatLimits(c)}</span>}>
            <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-5">
              {samples(c).map((n) => {
                const at = place(c.id, n)
                const conflict = conflicts[at]
                const text = entries[at] ?? ''
                return conflict ? (
                  <Choice
                    key={n}
                    label={`${c.name}, sample ${n}`}
                    sampleNo={n}
                    mine={conflict.mine}
                    theirs={text}
                    author={
                      base.measurements.find((m) => m.characteristicId === c.id && m.sampleNo === n)?.recordedByName
                    }
                    onChoose={(chosen) => decide(at, chosen)}
                  />
                ) : (
                  <Sample key={n} characteristic={c} sampleNo={n} text={text} onChange={(typed) => enter(at, typed)} />
                )
              })}
            </div>
          </Panel>
        ))}
      </div>

      {can.decide && (
        <div className="mt-8 px-1">
          <Button look="danger" onClick={() => setStep('cancelling')}>
            Cancel inspection
          </Button>
        </div>
      )}

      {step === 'describing' && failing > 0 && (
        <Sheet title="Describe the nonconformity" onClose={close}>
          <p className="mb-5">
            {failing === 1 ? '1 value does' : `${failing} values do`} not conform. Completing the inspection rejects the
            lot and puts it on hold.
          </p>
          <Form
            submit="Reject lot and complete"
            done="Inspection completed, lot on hold"
            onSubmit={(values) => complete(readReport(values))}
          >
            <ReportFields quantity={summary.lotQuantity} />
          </Form>
        </Sheet>
      )}
      {step === 'cancelling' && (
        <Sheet title="Cancel this inspection" onClose={close}>
          <Form
            submit="Cancel inspection"
            done="Inspection cancelled"
            look="danger"
            onSubmit={async (values) => {
              const body = { reason: values.text('reason'), version: summary.version }
              await data(api.POST('/api/inspections/{id}/cancel', { params, body }))
              writeDraft(summary.id, me.id, {})
              await refresh()
            }}
          >
            <p>
              For an inspection that was started by mistake. It then counts for nothing. This is not possible when a
              saved value is outside its limits.
            </p>
            <TextArea label="Reason" name="reason" />
          </Form>
        </Sheet>
      )}

      {/* What scrolls below the bar fades out, so no row is cut in half. */}
      <div className="pointer-events-none sticky bottom-(--dock) z-10 -mx-2 bg-linear-to-t from-ground from-65% px-2 pt-14 pb-4">
        <div className="pointer-events-auto overflow-hidden rounded-2xl bg-raised shadow-bar">
          <div aria-hidden="true" className="h-1 bg-line">
            <div
              className={`h-full transition-[width] duration-500 ${failing > 0 ? 'bg-stop' : 'bg-go'}`}
              style={{ width: `${((all.length - missing) / all.length) * 100}%` }}
            />
          </div>
          <div className="grid gap-3 px-4 py-3.5 sm:px-5">
            {!outdated && <ErrorMessage error={error} />}
            {(outdated || isStale(error)) && (
              <div role="alert" className="grid justify-items-start gap-3 rounded-xl bg-hold-wash p-4 text-hold">
                <p className="font-medium">
                  Someone else saved values for this inspection. Load them first. Where you have both changed the same
                  value, you choose which one counts.
                </p>
                <Button look="secondary" disabled={pending} onClick={() => void run(load)}>
                  Load the values of the others
                </Button>
              </div>
            )}
            {undecided > 0 && (
              <p role="alert" className="rounded-xl bg-hold-wash p-4 font-medium text-hold">
                You and someone else have changed {undecided === 1 ? 'the same value' : `the same ${undecided} values`}.
                Choose which one counts in the marked {undecided === 1 ? 'field' : 'fields'}.
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
              <p role="status" className="tabular-nums">
                <span className="font-semibold">
                  {all.length - missing} of {all.length}
                </span>{' '}
                values
                {failing > 0 && ', '}
                {failing > 0 && <span className="font-semibold text-stop">{failing} outside the limits</span>}
                {saved ? '' : ', not saved yet'}
              </p>
              <div className="flex gap-2.5">
                <Button
                  look="secondary"
                  disabled={pending || saved || undecided > 0}
                  onClick={() => void run(save).then((worked) => worked && notify('Values saved'))}
                >
                  Save
                </Button>
                <Button
                  disabled={pending || missing > 0 || undecided > 0}
                  onClick={() => (failing > 0 ? setStep('describing') : void run(() => complete(null)))}
                >
                  Complete
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

/** Two people have changed the same value. Neither is overwritten before someone has seen both. */
function Choice({
  label,
  sampleNo,
  mine,
  theirs,
  author = 'Someone else',
  onChoose,
}: {
  label: string
  sampleNo: number
  mine: string
  theirs: string
  author?: string
  onChoose: (text: string) => void
}) {
  const button =
    'grid min-h-11 w-full content-center rounded-lg bg-raised px-3 py-1.5 text-left transition-colors hover:bg-wash'
  return (
    <div role="group" aria-label={`${label}, two values`} className="min-w-0">
      <p aria-hidden="true" className="mb-1.5 text-sm text-muted">
        Sample {sampleNo}
      </p>
      <div className="grid gap-1 rounded-xl bg-hold-wash p-1 ring-1 ring-hold">
        {[
          { text: mine, whose: 'Yours' },
          { text: theirs, whose: author },
        ].map(({ text, whose }) => (
          <button key={whose} type="button" className={button} onClick={() => onChoose(text)}>
            <span className="sr-only">{label}:</span>{' '}
            <span className="text-lg leading-6 font-semibold break-words tabular-nums">{inWords(text)}</span>{' '}
            <span className="text-sm break-words text-muted">{whose}</span>
          </button>
        ))}
      </div>
    </div>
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

  if (c.kind === 'ATTRIBUTE') {
    return (
      <fieldset className="min-w-0">
        <legend className="mb-1.5 text-sm text-muted">Sample {sampleNo}</legend>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-ground p-1">
          {(['yes', 'no'] as const).map((value) => (
            <label
              key={value}
              className={`relative flex min-h-10 items-center justify-center rounded-lg text-center font-semibold transition-colors has-focus-visible:outline-2 has-focus-visible:outline-accent ${
                text !== value
                  ? 'text-muted hover:text-ink'
                  : value === 'yes'
                    ? 'bg-go-wash text-go shadow-surface'
                    : 'bg-stop-wash text-stop shadow-surface'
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
  const wrong = judgement === 'fails' || judgement === 'unreadable'
  const number = parseNumber(text)
  const verdict = {
    empty: '',
    unreadable: objection(text),
    conforms: 'OK',
    fails: number !== null && formatExcess(number, c),
  }[judgement]
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm text-muted">
        <span aria-hidden="true">Sample {sampleNo}</span>
        <span className="sr-only">{label}</span>
      </label>
      <div
        className={`rounded-xl border bg-raised transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent ${
          wrong ? 'border-stop ring-1 ring-stop' : 'border-field hover:border-ink'
        }`}
      >
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={text}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={wrong || undefined}
          aria-describedby={`${id}-verdict`}
          className={`w-full rounded-t-xl bg-transparent scroll-mb-40 px-3 pt-2.5 pb-1 text-2xl leading-9 font-semibold tracking-tight tabular-nums outline-none sm:px-3.5 sm:text-[1.75rem] ${wrong ? 'text-stop' : ''}`}
        />
        <div className="px-3 pb-2.5 sm:px-3.5">
          <Gauge value={number} limits={c} />
        </div>
      </div>
      <p
        id={`${id}-verdict`}
        className={`mt-1 min-h-5 text-sm font-medium ${judgement === 'conforms' ? 'text-go' : 'text-stop'}`}
      >
        {verdict}
      </p>
    </div>
  )
}
