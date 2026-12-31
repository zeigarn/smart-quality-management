import { useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  Fragment,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type FormEvent,
  type ReactNode,
} from 'react'
import { ApiError, type FieldError } from '../api/client'
import { fromServer, t } from '../language'
import { Icon } from './icons'
import { useNotify } from './notice'

const base =
  'relative inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5.5 font-semibold whitespace-nowrap transition-[background-color,opacity] active:opacity-70 disabled:opacity-45'
const looks = {
  primary: 'bg-accent text-on-accent hover:opacity-85',
  secondary: 'shadow-[inset_0_0_0_1.5px_currentColor] hover:bg-paper',
  /** On the dark bar of an inspection. */
  bar: 'bg-on-bar text-bar hover:opacity-85',
  barSecondary: 'shadow-[inset_0_0_0_1.5px_currentColor] hover:bg-on-bar/10',
  danger: 'text-stop shadow-[inset_0_0_0_1.5px_currentColor] hover:bg-stop-wash',
}

export function buttonClass(look: keyof typeof looks = 'primary') {
  return `${base} ${looks[look]}`
}

export function Button({
  look = 'primary',
  type = 'button',
  className = '',
  ...props
}: ComponentProps<'button'> & { look?: keyof typeof looks }) {
  return <button type={type} className={`${buttonClass(look)} ${className}`} {...props} />
}

const Errors = createContext<ApiError | null>(null)

/** The last part of a path counts: "report.description" belongs to the field "description". */
function useFieldError(name: string) {
  const error = useContext(Errors)?.fields.find((e) => e.field === name || e.field.endsWith(`.${name}`))
  return error && fromServer(error.message)
}

const control =
  'w-full min-h-12 rounded-xl border border-field px-3.5 py-2 transition-colors hover:border-ink aria-invalid:border-stop aria-invalid:ring-1 aria-invalid:ring-stop placeholder:text-muted'

interface FieldProps {
  label: string
  name: string
  hint?: string
}

function Field({ label, name, hint, render }: FieldProps & { render: (props: ControlProps) => ReactNode }) {
  const id = useId()
  const error = useFieldError(name)
  const described = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ')
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-medium">
        {label}
      </label>
      {render({
        id,
        name,
        className: control,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': described || undefined,
      })}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-stop">
          {error}
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  )
}

interface ControlProps {
  id: string
  name: string
  className: string
  'aria-invalid': true | undefined
  'aria-describedby': string | undefined
}

export function Input({ label, hint, name, ...props }: FieldProps & ComponentProps<'input'>) {
  return <Field label={label} name={name} hint={hint} render={(p) => <input {...p} {...props} />} />
}

export function TextArea({ label, hint, name, ...props }: FieldProps & ComponentProps<'textarea'>) {
  return <Field label={label} name={name} hint={hint} render={(p) => <textarea rows={4} {...p} {...props} />} />
}

/** Without a `defaultValue`, nothing is chosen. A record should not say what nobody has decided. */
export function Select({ label, hint, name, children, ...props }: FieldProps & ComponentProps<'select'>) {
  const open = props.defaultValue === undefined && props.value === undefined
  return (
    <Field
      label={label}
      name={name}
      hint={hint}
      render={(p) => (
        <div className="relative">
          <select
            {...p}
            {...props}
            defaultValue={open ? '' : props.defaultValue}
            className={`${p.className} appearance-none truncate pr-10`}
          >
            {open && (
              <option value="" disabled hidden>
                {t.common.choose}
              </option>
            )}
            {children}
          </select>
          <Icon name="down" className="pointer-events-none absolute top-3.5 right-3 size-4 text-muted" />
        </div>
      )}
    />
  )
}

export function options(labels: Record<string, string>) {
  return Object.entries(labels).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ))
}

/** A mistake that the page can see itself. It is shown like the same mistake found by the server. */
export function mistake(field: string, message: string) {
  return corrections([{ field, message }])
}

const corrections = (fields: FieldError[]) => new ApiError(400, 'invalid', t.form.toCorrect, fields)

/** The values of a form by name. */
export class Values {
  /** Found while reading. They are shown together with what the server finds. */
  readonly mistakes: FieldError[] = []

  constructor(private readonly form: FormData) {}

  /** A select without any options is not sent by the browser. That counts as empty. */
  text(name: string) {
    const value = this.form.get(name)
    return typeof value === 'string' ? value : ''
  }

  /** Something from a list. */
  choice(name: string) {
    return this.text(name) || this.missing(name, t.form.chooseOne)
  }

  /**
   * Only digits, because "1.000" is a thousand for one person and one for another. Anything else becomes 0, which the
   * server never accepts. So the person sees all mistakes of the form at once.
   */
  number(name: string) {
    const text = this.text(name).trim()
    if (/^\d{1,9}$/.test(text)) return Number(text)
    this.mistakes.push({
      field: name,
      message: /^\d+$/.test(text) ? t.form.tooLarge : t.form.wholeNumber,
    })
    return 0
  }

  date(name: string) {
    return this.text(name) || this.missing(name, t.form.enterDay)
  }

  /** Becomes null, which the server never accepts here, so it still names all other mistakes (see `number`). */
  private missing(field: string, message: string) {
    this.mistakes.push({ field, message })
    return null as unknown as string
  }

  checked(name: string) {
    return this.form.has(name)
  }
}

/** Runs what a form does, and keeps the error and the waiting state. */
export function useSubmit() {
  const client = useQueryClient()
  const [error, setError] = useState<ApiError | null>(null)
  const [pending, setPending] = useState(false)

  /** @returns whether it worked */
  async function run(work: () => Promise<unknown>) {
    if (pending) return false
    setPending(true)
    setError(null)
    try {
      await work()
      return true
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      // The app then asks for the password over this page, so nothing that was typed is lost.
      if (e.code === 'signed-out') client.setQueryData(['me'], null)
      setError(e)
      return false
    } finally {
      setPending(false)
    }
  }
  return { error, pending, run }
}

const LoadAgain = createContext<(() => Promise<void>) | null>(null)

/**
 * For a form that starts with the values of a record. It keeps the record it was opened with, although the page loads
 * new data now and then. Otherwise old values would be saved as if they were based on the newest state.
 */
export function Opened<T extends { version: number }>({
  record,
  children,
}: {
  record: T
  children: (record: T) => ReactNode
}) {
  const client = useQueryClient()
  const [opened, setOpened] = useState(record)
  const [again, setAgain] = useState(false)
  if (again && record.version !== opened.version) {
    setOpened(record)
    setAgain(false)
  }
  const load = async () => {
    setAgain(true)
    await client.invalidateQueries()
  }
  return (
    <LoadAgain value={load}>
      <Fragment key={opened.version}>{children(opened)}</Fragment>
    </LoadAgain>
  )
}

interface FormProps {
  onSubmit: (values: Values) => Promise<unknown>
  submit: string
  /** What to say when it worked. */
  done?: string
  look?: keyof typeof looks
  children?: ReactNode
  onCancel?: () => void
  cancel?: string
}

export function Form({ onSubmit, submit, done, look, children, onCancel, cancel = t.common.back }: FormProps) {
  const { error, pending, run } = useSubmit()
  const notify = useNotify()
  const client = useQueryClient()
  const loadAgain = useContext(LoadAgain)
  const form = useRef<HTMLFormElement>(null)

  async function submitted(values: Values) {
    try {
      await onSubmit(values)
    } catch (e) {
      if (!(e instanceof ApiError) || values.mistakes.length === 0 || e.code === 'signed-out') throw e
      throw corrections([...values.mistakes, ...e.fields])
    }
    if (values.mistakes.length > 0) throw corrections(values.mistakes)
  }

  async function handle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new Values(new FormData(event.currentTarget))
    // Inside "async", so that a mistake found while reading the values is shown too.
    if (await run(() => submitted(values))) {
      if (done) notify(done)
    }
  }
  // An effect, because it runs when the messages are there. The person continues where something has to be corrected.
  useEffect(() => {
    if (error) form.current?.querySelector<HTMLElement>('[aria-invalid]')?.focus()
  }, [error])
  return (
    <Errors value={error}>
      <form ref={form} onSubmit={(event) => void handle(event)} noValidate className="grid gap-5">
        {children}
        <ErrorMessage error={error} />
        {error?.code === 'stale' && (
          <div>
            {/* In a form with old values they are replaced. In any other form, what was typed stays. */}
            <Button look="secondary" onClick={() => void (loadAgain ?? (() => client.invalidateQueries()))()}>
              {t.form.loadAgain}
            </Button>
          </div>
        )}
        <div className="flex flex-wrap gap-2.5">
          <Button type="submit" look={look} disabled={pending}>
            {submit}
          </Button>
          {onCancel && (
            <Button look="secondary" onClick={onCancel}>
              {cancel}
            </Button>
          )}
        </div>
      </form>
    </Errors>
  )
}

export function ErrorMessage({ error }: { error: Error | null }) {
  if (!error) return null
  return (
    <p role="alert" className="rounded-xl bg-stop-wash px-4 py-3 font-medium text-stop">
      {fromServer(error.message)}
    </p>
  )
}
