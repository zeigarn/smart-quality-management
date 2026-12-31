import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { api, ApiError, data, type Schemas } from '../api/client'
import { decimalsIn, formatExcess, formatLimits, formatNumber, localNumber, parseNumber } from '../format'
import { ncNumber } from '../labels'
import { language, t } from '../language'
import { useCan, useMe } from '../session'
import { Button, ErrorMessage, Form, TextArea, useSubmit } from '../ui/form'
import { isWithin, Ruler } from '../ui/gauge'
import { History } from '../ui/History'
import { BackLink, Facts, Loaded, PageTitle, Panel, Signed, TextLink } from '../ui/layout'
import { useNotify } from '../ui/notice'
import { readReport, ReportFields } from '../ui/ReportFields'
import { Sheet } from '../ui/sheet'
import { InspectionTag } from '../ui/tag'
import { changes, identical, merge, readDraft, same, writeDraft, type Draft, type Entries } from './draft'
import { useRefresh } from './queries'

type Inspection = Schemas['InspectionView']
type Characteristic = Schemas['CharacteristicDetails']
type Measurement = Schemas['MeasurementView']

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
            title={t.inspection.title(value.summary.lotNumber)}
            above={
              <BackLink to={`/lots/${value.summary.lotId}`}>{t.common.lotNamed(value.summary.lotNumber)}</BackLink>
            }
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
  const { summary, plan, everyPart, measurements } = inspection
  return (
    <div className="grid gap-10">
      <NotSaved inspection={inspection} />
      <Panel plain>
        <Facts
          items={[
            [t.common.product, `${summary.productCode} ${summary.productName}`],
            [t.common.plan, t.common.revision(plan.revision)],
            [t.inspection.samples, everyPart ? t.inspection.everyPartWas : null],
            [t.common.started, <Signed at={summary.startedAt} by={summary.startedByName} />],
            [
              t.inspection.finished,
              summary.finishedAt && <Signed at={summary.finishedAt} by={summary.finishedByName} />,
            ],
            [t.inspection.cancelReason, summary.cancelReason],
            [
              t.inspection.nonconformity,
              summary.nonconformityId && summary.nonconformityNumber && (
                <TextLink to={`/nonconformities/${summary.nonconformityId}`}>
                  {ncNumber(summary.nonconformityNumber)}
                </TextLink>
              ),
            ],
          ]}
        />
      </Panel>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {plan.characteristics.map((c) => (
          <Plate
            key={c.id}
            characteristic={c}
            values={samples(c).map(
              (n) => measurements.find((x) => x.characteristicId === c.id && x.sampleNo === n)?.numericValue ?? null,
            )}
          >
            <ol className={row(c)}>
              {samples(c).map((sampleNo) => {
                const m = measurements.find((x) => x.characteristicId === c.id && x.sampleNo === sampleNo)
                return (
                  <li key={sampleNo} className="min-w-0">
                    <p className="text-muted">{t.inspection.sample(sampleNo)}</p>
                    <p className={`reading my-1 ${sizeOf(c, 6)} ${m && !m.conforming ? 'text-stop' : ''}`}>
                      {!m
                        ? t.inspection.noValue
                        : (written(m, c, measurements) ?? (m.attributeOk ? t.inspection.ok : t.inspection.notOk))}
                    </p>
                    {m && !m.conforming && (
                      <p className="font-medium text-stop">
                        {(m.numericValue !== null && formatExcess(m.numericValue, c)) || t.inspection.fails}
                      </p>
                    )}
                  </li>
                )
              })}
            </ol>
          </Plate>
        ))}
      </div>
      <History entityId={summary.id} />
    </div>
  )
}

/**
 * A number as it was typed. The end of "20.00" says how exactly it was measured. Where that is not known, it gets as
 * many decimals as the most exact value of its characteristic, and at least as many as the limits have.
 */
function written(m: Measurement, c: Characteristic | undefined, all: Measurement[]) {
  if (m.numericValue === null) return null
  return formatNumber(m.numericValue, m.decimals ?? (c && usualDecimals(c, all)))
}

function usualDecimals(c: Characteristic, all: Measurement[]) {
  const numbers = [
    c.lowerLimit,
    c.upperLimit,
    ...all.filter((m) => m.characteristicId === c.id).map((m) => m.numericValue),
  ]
  return Math.max(0, ...numbers.map((n) => (String(n ?? '').split('.')[1] ?? '').length))
}

/** Many samples need the whole width, a few of them share it with another characteristic. */
const isWide = (c: Characteristic) => c.sampleSize > 3
const row = (c: Characteristic) =>
  `grid grid-cols-2 gap-x-5 gap-y-5 sm:gap-x-8 ${isWide(c) ? 'sm:grid-cols-3 lg:grid-cols-5' : 'sm:grid-cols-3'}`
/** Long numbers are set smaller, so they stay whole. */
const sizeOf = (c: Characteristic, length: number) =>
  length > 6 ? 'text-[2.25rem]' : isWide(c) ? 'text-[3rem] lg:text-[4.5rem]' : 'text-[3rem] lg:text-[3.5rem]'

/** The same for all fields of a row, whatever stands in them. */
const heightOf = (c: Characteristic) => (isWide(c) ? 'h-13.5 lg:h-20' : 'h-13.5 lg:h-15.5')

/** One characteristic with all its samples, and the ruler on which they lie. */
function Plate({
  characteristic: c,
  values,
  children,
}: {
  characteristic: Characteristic
  values: (number | null)[]
  children: ReactNode
}) {
  return (
    <section
      className={`min-w-0 overflow-hidden rounded-2xl bg-paper shadow-surface ${isWide(c) ? 'lg:col-span-2' : ''}`}
    >
      <div className="p-5 sm:px-7 sm:pt-6">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4">
          <h2>{c.name}</h2>
          <p className="text-muted">{formatLimits(c)}</p>
        </div>
        {children}
      </div>
      {c.kind === 'NUMERIC' && <Ruler values={values} limits={c} />}
    </section>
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
        ? [`${t.inspection.sampleOf(c.name, n)}: ${inWords(change.mine)}`]
        : []
    }),
  )
  if (lines.length === 0) return null
  return (
    <div role="alert" className="grid justify-items-start gap-3 rounded-2xl bg-hold-wash p-5 text-hold sm:p-6">
      <p className="font-medium">{t.inspection.notSaved}</p>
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
        {t.inspection.discard}
      </Button>
    </div>
  )
}

/** A value as it is shown outside its field. */
const inWords = (text: string) =>
  ({ yes: t.inspection.ok, no: t.inspection.notOk, '': t.inspection.noValueInside })[text.trim()] ??
  localNumber(text.trim())

function toEntries({ plan, measurements }: Inspection): Entries {
  const characteristics = new Map(plan.characteristics.map((c) => [c.id, c]))
  return Object.fromEntries(
    measurements.map((m) => [
      place(m.characteristicId, m.sampleNo),
      written(m, characteristics.get(m.characteristicId), measurements) ?? (m.attributeOk ? 'yes' : 'no'),
    ]),
  )
}

/** A typed number with the decimal sign of the current language, whichever it was typed with. */
const rewritten = (text: string) => (parseNumber(text) === null ? text : localNumber(text.trim().replace(',', '.')))

type Judgement = 'empty' | 'unreadable' | 'conforms' | 'fails'

/** Why the server would not accept a number, or null. */
export function objection(text: string) {
  const number = parseNumber(text)
  if (number === null) return t.inspection.notNumber
  if (/[.,]\d{5,}\s*$/.test(text)) return t.inspection.decimals
  return Math.abs(number) >= 1e8 ? t.inspection.tooLarge : null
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
  // The numbers in the fields follow the language, so that a point and a comma do not stand side by side.
  const [writtenIn, setWrittenIn] = useState(language)
  if (writtenIn !== language) {
    setWrittenIn(language)
    setFields((old) => ({
      ...old,
      entries: Object.fromEntries(Object.entries(old.entries).map(([at, text]) => [at, rewritten(text)])),
    }))
  }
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
  // Sample 1 of two characteristics can be the same part, so the numbers are not added up.
  const failedParts = Math.max(
    ...plan.characteristics.map((c) => all.filter((x) => x.c === c && x.judgement === 'fails').length),
  )
  const unreadable = count('unreadable')
  const missing = count('empty') + unreadable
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
    const stored = toEntries(base)
    /** A value that nobody has touched stays as it is, also when it does not say how exactly it was measured. */
    const decimalsToSave = (at: string, text: string) =>
      identical(stored[at], text)
        ? (base.measurements.find((m) => place(m.characteristicId, m.sampleNo) === at)?.decimals ?? null)
        : decimalsIn(text)
    const measurements = all
      // What cannot be read is no reason to remove the value that is saved. It stays until there is a new one.
      .map((x) => (x.judgement === 'unreadable' ? { ...x, text: stored[place(x.c.id, x.n)] ?? '' } : x))
      .filter(({ text }) => text.trim() !== '')
      .map(({ c, n, text }) => ({
        characteristicId: c.id,
        sampleNo: n,
        numericValue: c.kind === 'NUMERIC' ? parseNumber(text) : null,
        decimals: c.kind === 'NUMERIC' ? decimalsToSave(place(c.id, n), text) : null,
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
    const field = fields[fields.indexOf(event.target) + 1]
    field?.focus()
    // What is typed next replaces the old value. Otherwise "19.99" would become "19.9920.00".
    if (field?.type === 'text') field.select()
  }

  const close = () => setStep('measuring')
  return (
    <>
      <p className="-mt-3 mb-6 text-muted lg:-mt-5">
        {t.inspection.about(`${summary.productCode} ${summary.productName}`, plan.revision, summary.startedByName)}
      </p>
      {base.everyPart && <p className="mb-6">{t.inspection.everyPart}</p>}
      <div ref={grid} onKeyDown={next} className="grid items-start gap-5 lg:grid-cols-2">
        {plan.characteristics.map((c) => (
          <Plate
            key={c.id}
            characteristic={c}
            values={samples(c).map((n) => {
              const text = entries[place(c.id, n)] ?? ''
              return judge(c, text) === 'conforms' || judge(c, text) === 'fails' ? parseNumber(text) : null
            })}
          >
            <div className={row(c)}>
              {samples(c).map((n) => {
                const at = place(c.id, n)
                const conflict = conflicts[at]
                const text = entries[at] ?? ''
                return conflict ? (
                  <Choice
                    key={n}
                    label={t.inspection.sampleOf(c.name, n)}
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
          </Plate>
        ))}
      </div>

      {can.decide && (
        <div className="mt-8 px-1">
          <Button look="danger" onClick={() => setStep('cancelling')}>
            {t.inspection.cancel}
          </Button>
        </div>
      )}

      {step === 'describing' && failing > 0 && (
        <Sheet title={t.inspection.describe} onClose={close}>
          <p className="mb-5">{t.inspection.describeText(failing)}</p>
          <Form
            submit={t.inspection.reject}
            done={t.inspection.rejected}
            onSubmit={(values) => complete(readReport(values))}
          >
            <ReportFields quantity={summary.lotQuantity} failed={failedParts} />
          </Form>
        </Sheet>
      )}
      {step === 'cancelling' && (
        <Sheet title={t.inspection.cancelTitle} onClose={close}>
          <Form
            submit={t.inspection.cancel}
            done={t.inspection.cancelled}
            look="danger"
            onSubmit={async (values) => {
              const body = { reason: values.text('reason'), version: summary.version }
              await data(api.POST('/api/inspections/{id}/cancel', { params, body }))
              writeDraft(summary.id, me.id, {})
              await refresh()
            }}
          >
            <p>{t.inspection.cancelText}</p>
            <TextArea label={t.common.reason} name="reason" />
          </Form>
        </Sheet>
      )}

      <div className="bar low:static sticky bottom-(--dock) z-10 mt-8 bg-bar py-4 text-on-bar lg:-mb-10">
        <div>
          <div className="grid gap-3">
            {!outdated && <ErrorMessage error={error} />}
            {(outdated || isStale(error)) && (
              <div role="alert" className="grid justify-items-start gap-3 rounded-xl bg-hold-wash p-4 text-hold">
                <p className="font-medium">{t.inspection.others}</p>
                <Button look="secondary" disabled={pending} onClick={() => void run(load)}>
                  {t.inspection.loadOthers}
                </Button>
              </div>
            )}
            {undecided > 0 && (
              <p role="alert" className="rounded-xl bg-hold-wash p-4 font-medium text-hold">
                {t.inspection.conflicts(undecided)}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              {/* One line for each value, in the order of the page. */}
              <div aria-hidden="true" className="flex h-9 items-center gap-1.5 max-sm:hidden">
                {all.length <= 40 &&
                  all.map(({ c, n, judgement }) => (
                    <span
                      key={place(c.id, n)}
                      className={`w-1 transition-colors ${n === 1 ? 'ml-2 first:ml-0' : ''} ${
                        judgement === 'fails'
                          ? 'h-9 bg-stop-on-bar'
                          : judgement === 'conforms'
                            ? 'h-6.5 bg-on-bar'
                            : 'h-6.5 bg-on-bar/30'
                      }`}
                    />
                  ))}
              </div>
              <p role="status" className="mr-auto tabular-nums">
                {t.inspection.filled(all.length - missing, all.length)}
                {failing > 0 && ', '}
                {failing > 0 && (
                  <span className="font-semibold text-stop-on-bar">
                    {t.inspection.outside(failing)}
                    <span className="max-sm:sr-only">{t.inspection.theLimits}</span>
                  </span>
                )}
                {unreadable > 0 && ', '}
                {unreadable > 0 && (
                  <span className="font-semibold text-stop-on-bar">{t.inspection.unreadable(unreadable)}</span>
                )}
                {!saved && <span className="max-sm:sr-only">{t.inspection.unsaved}</span>}
              </p>
              <div className="flex gap-2.5">
                <Button
                  look="barSecondary"
                  disabled={pending || saved || undecided > 0}
                  onClick={() =>
                    void run(save).then(
                      (worked) =>
                        worked && notify(unreadable === 0 ? t.inspection.saved : t.inspection.savedExcept(unreadable)),
                    )
                  }
                >
                  {t.common.save}
                </Button>
                <Button
                  look="bar"
                  disabled={pending || missing > 0 || undecided > 0}
                  onClick={() => (failing > 0 ? setStep('describing') : void run(() => complete(null)))}
                >
                  {t.inspection.complete}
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
  author = t.inspection.someoneElse,
  onChoose,
}: {
  label: string
  sampleNo: number
  mine: string
  theirs: string
  author?: string
  onChoose: (text: string) => void
}) {
  const button = 'grid min-h-12 w-full content-center bg-raised px-3 py-1.5 text-left transition-colors hover:bg-wash'
  return (
    <div role="group" aria-label={t.inspection.twoValues(label)} className="min-w-0">
      <p aria-hidden="true" className="mb-1.5 text-muted">
        {t.inspection.sample(sampleNo)}
      </p>
      <div className="grid gap-0.5 bg-hold p-0.5">
        {[
          { text: mine, whose: t.inspection.yours },
          { text: theirs, whose: author },
        ].map(({ text, whose }) => (
          <button key={whose} type="button" className={button} onClick={() => onChoose(text)}>
            <span className="sr-only">{label}:</span>{' '}
            <span className="text-xl leading-7 font-semibold break-words tabular-nums">{inWords(text)}</span>{' '}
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
  const label = t.inspection.sampleOf(c.name, sampleNo)
  const id = `m-${c.id}-${sampleNo}`

  if (c.kind === 'ATTRIBUTE') {
    return (
      <fieldset className="min-w-0">
        <legend className="mb-1.5 text-muted">{t.inspection.sample(sampleNo)}</legend>
        <div className="grid grid-cols-2 rounded-xl border border-field bg-raised">
          {(['yes', 'no'] as const).map((value) => (
            <label
              key={value}
              className={`relative flex min-h-14 items-center justify-center text-center text-lg font-medium transition-colors not-first:border-l not-first:border-field has-focus-visible:z-1 has-focus-visible:outline-3 has-focus-visible:outline-ink ${
                text !== value
                  ? 'text-muted hover:text-ink'
                  : value === 'yes'
                    ? 'bg-ink text-ground'
                    : 'bg-stop text-on-accent'
              }`}
            >
              <input
                type="radio"
                className="absolute inset-0 cursor-pointer opacity-0"
                name={id}
                aria-label={`${label}: ${value === 'yes' ? t.inspection.ok : t.inspection.notOk}`}
                checked={text === value}
                onChange={() => onChange(value)}
              />
              {value === 'yes' ? t.inspection.ok : t.inspection.notOk}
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
    conforms: t.inspection.ok,
    fails: number !== null && formatExcess(number, c),
  }[judgement]
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-muted">
        <span aria-hidden="true">{t.inspection.sample(sampleNo)}</span>
        <span className="sr-only">{label}</span>
      </label>
      {/* It reads like a display. The line below it says that something can be entered. */}
      <input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        value={text}
        onChange={(e) => onChange(e.target.value)}
        // A number typed with the other decimal sign then looks like its neighbours.
        onBlur={() => localNumber(text) !== text && onChange(localNumber(text))}
        // Out from under the bar.
        onFocus={(e) => e.target.scrollIntoView({ block: 'nearest' })}
        aria-invalid={wrong || undefined}
        aria-describedby={`${id}-verdict`}
        className={`reading block w-full scroll-mb-48 my-2.5 max-sm:scroll-mb-60 border-b-2 bg-transparent transition-colors outline-none focus:bg-raised focus:shadow-[0_0_0_6px_var(--color-raised),0_0_0_8px_var(--color-ink)] ${heightOf(c)} ${sizeOf(c, text.length)} ${
          wrong ? 'border-stop text-stop' : text ? 'border-line hover:border-ink' : 'border-ink'
        }`}
      />
      <p
        id={`${id}-verdict`}
        className={`min-h-6 ${judgement === 'conforms' ? 'text-muted' : 'font-semibold text-stop'}`}
      >
        {verdict}
      </p>
    </div>
  )
}
