import { formatNumber } from '../format'

interface Limits {
  lowerLimit: number | null
  upperLimit: number | null
}

export function isWithin(value: number, { lowerLimit, upperLimit }: Limits) {
  return (lowerLimit === null || value >= lowerLimit) && (upperLimit === null || value <= upperLimit)
}

/** 1, 2 or 5, and a power of ten: the largest such step that fits at least `parts` times into a length. */
function step(length: number, parts: number) {
  const rough = length / parts
  const power = 10 ** Math.floor(Math.log10(rough))
  return [5, 2, 1].map((n) => n * power).find((s) => s <= rough * 1.0001) ?? power
}

/**
 * The part of the ruler that is shown. The middle half is the tolerance. With one limit, the ruler shows as much of the
 * right side as of the wrong one, enough for all values that are not absurd.
 */
export function rulerOf({ lowerLimit, upperLimit }: Limits, values: number[] = []) {
  if (lowerLimit !== null && upperLimit !== null && upperLimit > lowerLimit) {
    const edge = (upperLimit - lowerLimit) / 2
    return { from: lowerLimit - edge, to: upperLimit + edge }
  }
  const limit = lowerLimit ?? upperLimit ?? 0
  const size = Math.abs(limit) || 1
  const far = Math.max(0, ...values.map((v) => Math.abs(v - limit))) * 1.25
  // Nothing measured in a workshop is below zero when its limit is not.
  const reach = Math.min(Math.max(far, size / 4), size)
  return { from: limit - reach, to: limit + reach }
}

/** In percent of the ruler. What lies beyond it stays at its end. */
export function placeOn({ from, to }: { from: number; to: number }, value: number) {
  return Math.min(99, Math.max(1, ((value - from) / (to - from)) * 100))
}

const round = (n: number) => Number(n.toFixed(6))

/**
 * One ruler for all samples, so that a drift is seen at once. It is only a picture: the values, and how far one lies
 * outside, stand in words above it.
 */
export function Ruler({ values, limits }: { values: (number | null)[]; limits: Limits }) {
  const known = values.filter((v) => v !== null)
  const ruler = rulerOf(limits, known)
  const length = ruler.to - ruler.from
  const major = step(length, 6)
  const minor = major / 10
  const first = Math.ceil(round(ruler.from / minor))
  const last = Math.floor(round(ruler.to / minor))
  const ticks = Array.from({ length: last - first + 1 }, (_, i) => first + i)
  const { lowerLimit, upperLimit } = limits
  const bounds = [lowerLimit, upperLimit].filter((l) => l !== null)
  const at = (value: number) => ((value - ruler.from) / length) * 100
  const digits = Math.max(0, ...[major, ...bounds].map((n) => (String(round(n)).split('.')[1] ?? '').length))
  // Two samples with the same value share one needle.
  const needles = new Map<number, number[]>()
  values.forEach((v, i) => v !== null && needles.set(v, [...(needles.get(v) ?? []), i + 1]))
  return (
    <div aria-hidden="true" className="relative -mt-2 h-33 overflow-hidden tabular-nums select-none">
      {lowerLimit !== null && (
        <div
          className="beyond absolute bottom-0 left-0 h-21 border-r-2 border-ink"
          style={{ width: `${at(lowerLimit)}%` }}
        />
      )}
      {upperLimit !== null && (
        <div
          className="beyond absolute right-0 bottom-0 h-21 border-l-2 border-ink"
          style={{ width: `${100 - at(upperLimit)}%` }}
        />
      )}
      <svg className="absolute inset-x-0 bottom-0 h-21 w-full text-ink" stroke="currentColor">
        <path d="M0 1H9999" strokeWidth="2" />
        {ticks.map((n) => {
          const size = n % 10 === 0 ? 30 : n % 5 === 0 ? 20 : 12
          const x = `${at(n * minor)}%`
          return (
            <line
              key={n}
              x1={x}
              x2={x}
              y1="1"
              y2={size}
              strokeWidth={size === 30 ? 1.75 : 1}
              className={size === 12 ? 'max-sm:hidden' : ''}
            />
          )
        })}
      </svg>
      {ticks
        .filter((n) => n % 10 === 0)
        .map((n) => n * minor)
        .filter((v) => at(v) > 3 && at(v) < 97 && bounds.every((b) => Math.abs(at(b) - at(v)) > 8))
        .map((v) => (
          <Figure key={v} at={at(v)} className="text-muted max-sm:hidden">
            {formatNumber(v, digits)}
          </Figure>
        ))}
      {bounds.map((b) => (
        <Figure key={b} at={at(b)} className="text-lg font-semibold">
          {formatNumber(b, digits)}
        </Figure>
      ))}
      {[...needles].map(([value, numbers]) => (
        <div
          key={numbers[0]}
          className={`absolute bottom-20.5 grid w-24 -translate-x-1/2 justify-items-center transition-[left] duration-500 ease-settle ${
            isWithin(value, limits) ? 'text-ink' : 'z-1 text-stop'
          }`}
          style={{ left: `${placeOn(ruler, value)}%` }}
        >
          {/* Points away from the ruler if the value lies beyond it. */}
          <svg viewBox="0 0 20 18" className="h-4.5 w-5 overflow-visible" fill="currentColor">
            <path d={value > ruler.to ? 'M-4 0v18L10 9z' : value < ruler.from ? 'M24 0v18L10 9z' : 'M1 0h18L10 18z'} />
          </svg>
        </div>
      ))}
      {/* Always in the order of the samples: an element that is moved in the page jumps instead of sliding. */}
      {labelsOf(ruler, limits, needles)
        .toSorted((a, b) => Number(a.samples[0]) - Number(b.samples[0]))
        .map((label) => (
          <span
            key={label.samples.join()}
            className={`absolute bottom-25 w-24 -translate-x-1/2 text-center text-xl leading-6 font-semibold transition-[left] duration-500 ease-settle ${
              label.within ? 'text-ink' : 'z-1 text-stop'
            }`}
            style={{ left: `${label.at}%` }}
          >
            {label.samples.join(', ')}
          </span>
        ))}
    </div>
  )
}

/** The numbers of the samples above their needles. Needles that stand close together share one label. */
function labelsOf(ruler: ReturnType<typeof rulerOf>, limits: Limits, needles: Map<number, number[]>) {
  const labels: { at: number; end: number; within: boolean; samples: number[] }[] = []
  for (const [value, samples] of [...needles].sort(([a], [b]) => a - b)) {
    const at = placeOn(ruler, value)
    const within = isWithin(value, limits)
    const last = labels.at(-1)
    if (last && last.within === within && at - last.end < 3) {
      last.at += (at - last.end) / 2
      last.end = at
      last.samples.push(...samples)
    } else labels.push({ at, end: at, within, samples: [...samples] })
  }
  return labels
}

const Figure = ({ at, className, children }: { at: number; className: string; children: string }) => (
  <span
    className={`absolute bottom-5 -translate-x-1/2 rounded-lg bg-paper px-1.5 leading-6 ${className}`}
    style={{ left: `${at}%` }}
  >
    {children}
  </span>
)

/** The ruler as the sign of the application, on the page where people sign in. */
export function SignRuler() {
  const ticks = Array.from({ length: 81 }, (_, i) => i)
  return (
    <div aria-hidden="true" className="relative h-44 w-full overflow-hidden text-ink select-none">
      <div className="beyond absolute bottom-0 left-0 h-28 w-1/4 border-r-2 border-ink" />
      <div className="beyond absolute right-0 bottom-0 h-28 w-1/4 border-l-2 border-ink" />
      <svg className="absolute inset-x-0 bottom-0 h-28 w-full" stroke="currentColor">
        <path d="M0 1H9999" strokeWidth="2" />
        {ticks.map((n) => (
          <line
            key={n}
            x1={`${n * 1.25}%`}
            x2={`${n * 1.25}%`}
            y1="1"
            y2={n % 10 === 0 ? 50 : n % 5 === 0 ? 33 : 20}
            strokeWidth={n % 10 === 0 ? 2 : 1}
            className={n % 5 === 0 ? '' : 'max-sm:hidden'}
          />
        ))}
      </svg>
      <div className="needle-settles absolute inset-x-0 bottom-28 flex justify-center">
        <svg viewBox="0 0 20 18" className="h-8 w-9" fill="currentColor">
          <path d="M1 0h18L10 18z" />
        </svg>
      </div>
    </div>
  )
}
