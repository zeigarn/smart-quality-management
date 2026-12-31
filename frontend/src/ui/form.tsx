import { useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useId, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react'
import { ApiError } from '../api/client'

const base =
  'inline-flex min-h-10 items-center justify-center rounded px-4 font-semibold whitespace-nowrap disabled:opacity-55'
const looks = {
  primary: 'bg-steel text-on-steel hover:bg-steel-strong',
  secondary: 'border border-field bg-paper hover:bg-wash',
  danger: 'border border-stop bg-paper text-stop hover:bg-stop-wash',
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
  return useContext(Errors)?.fields.find((e) => e.field === name || e.field.endsWith(`.${name}`))?.message
}

const control = 'w-full min-h-10 rounded border border-field px-3 py-1.5 aria-invalid:border-stop aria-invalid:border-2'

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
      <label htmlFor={id} className="mb-1 block font-medium">
        {label}
      </label>
      {render({
        id,
        name,
        className: control,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': described || undefined,
      })}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm font-medium text-stop">
          {error}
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
  return <Field label={label} name={name} hint={hint} render={(p) => <textarea rows={3} {...p} {...props} />} />
}

export function Select({ label, hint, name, children, ...props }: FieldProps & ComponentProps<'select'>) {
  return (
    <Field
      label={label}
      name={name}
      hint={hint}
      render={(p) => (
        <select {...p} {...props}>
          {children}
        </select>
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

/** The values of a form by name. Every field that is asked for has to exist. */
export class Values {
  constructor(private readonly form: FormData) {}

  text(name: string) {
    const value = this.form.get(name)
    if (typeof value !== 'string') throw new Error(`The form has no field ${name}`)
    return value
  }

  /** A missing number becomes 0, which the server refuses with a message for this field. */
  number(name: string) {
    return Number(this.text(name)) || 0
  }

  checked(name: string) {
    return this.form.has(name)
  }
}

/** Runs what a form does, and keeps the error and the waiting state. */
export function useSubmit() {
  const [error, setError] = useState<ApiError | null>(null)
  const [pending, setPending] = useState(false)

  async function run(work: () => Promise<unknown>) {
    if (pending) return
    setPending(true)
    setError(null)
    try {
      await work()
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      setError(e)
    } finally {
      setPending(false)
    }
  }
  return { error, pending, run }
}

interface FormProps {
  onSubmit: (values: Values) => Promise<unknown>
  submit: string
  look?: keyof typeof looks
  children?: ReactNode
  onCancel?: () => void
}

export function Form({ onSubmit, submit, look, children, onCancel }: FormProps) {
  const { error, pending, run } = useSubmit()
  function handle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new Values(new FormData(form))
    void run(() => onSubmit(values)).then(() => {
      // After the messages have been drawn. The person continues where something has to be corrected.
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid]')?.focus())
    })
  }
  return (
    <Errors value={error}>
      <form onSubmit={handle} noValidate className="grid gap-4">
        {children}
        <ErrorMessage error={error} />
        {error?.code === 'stale' && <LoadAgain />}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" look={look} disabled={pending}>
            {submit}
          </Button>
          {onCancel && (
            <Button look="secondary" onClick={onCancel}>
              Back
            </Button>
          )}
        </div>
      </form>
    </Errors>
  )
}

/** Fetches what the other person changed. What is typed in the form stays. */
function LoadAgain() {
  const client = useQueryClient()
  return (
    <div>
      <Button look="secondary" onClick={() => void client.invalidateQueries()}>
        Load it again
      </Button>
    </div>
  )
}

export function ErrorMessage({ error }: { error: Error | null }) {
  if (!error) return null
  return (
    <p role="alert" className="rounded border-l-4 border-stop bg-stop-wash px-3 py-2 text-stop">
      {error.message}
    </p>
  )
}
