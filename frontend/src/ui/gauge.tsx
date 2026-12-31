interface Limits {
  lowerLimit: number | null
  upperLimit: number | null
}

export function isWithin(value: number, { lowerLimit, upperLimit }: Limits) {
  return (lowerLimit === null || value >= lowerLimit) && (upperLimit === null || value <= upperLimit)
}

/**
 * Where a value lies between its limits, like the needle of a dial gauge. The middle half is the tolerance. A value
 * far outside stays at the edge, and one that is only just outside keeps a visible distance from the limit.
 */
export function needlePosition(value: number, { lowerLimit, upperLimit }: Limits) {
  if (lowerLimit !== null && upperLimit !== null) {
    if (lowerLimit === upperLimit) return value === lowerLimit ? 50 : value < lowerLimit ? 4 : 96
    const at = 25 + ((value - lowerLimit) / (upperLimit - lowerLimit)) * 50
    if (value < lowerLimit) return Math.max(3, Math.min(at, 18))
    return value > upperLimit ? Math.min(97, Math.max(at, 82)) : at
  }
  // With one limit there is no scale, only a right and a wrong side.
  const inside = isWithin(value, { lowerLimit, upperLimit })
  if (lowerLimit !== null) return inside ? 65 : 10
  return inside ? 35 : 90
}

/** Only a picture. The text beside it says the same. */
export function Gauge({ value, limits }: { value: number | null; limits: Limits }) {
  const { lowerLimit, upperLimit } = limits
  const from = lowerLimit === null ? 0 : 25
  const to = upperLimit === null ? 100 : 75
  const at = value === null ? null : needlePosition(value, limits)
  const within = value !== null && isWithin(value, limits)
  // Longer numbers would run into each other. The limits are also in the heading above.
  const readable = [lowerLimit, upperLimit].every((limit) => String(limit ?? '').length <= 6)
  return (
    <div aria-hidden="true">
      <div className="relative h-6">
        <div className="absolute inset-x-0 top-2 h-2 rounded-full bg-line" />
        <div
          className={`absolute top-2 h-2 transition-colors ${value === null ? 'bg-field/35' : 'bg-go/40'} ${from === 0 ? 'rounded-l-full' : ''} ${to === 100 ? 'rounded-r-full' : ''}`}
          style={{ left: `${from}%`, right: `${100 - to}%` }}
        />
        {at !== null && !within && (
          <div
            className="absolute top-2 h-2 bg-stop/45"
            style={at < from ? { left: `${at}%`, right: `${100 - from}%` } : { left: `${to}%`, right: `${100 - at}%` }}
          />
        )}
        {lowerLimit !== null && <Limit at={from} />}
        {upperLimit !== null && <Limit at={to} />}
        {at !== null && (
          <div
            className={`absolute top-0 h-6 w-1.5 -translate-x-1/2 rounded-full ring-2 ring-paper transition-[left,background-color] duration-500 ease-settle ${within ? 'bg-go' : 'bg-stop'}`}
            style={{ left: `${at}%` }}
          />
        )}
      </div>
      {readable && (
        <div className="relative h-4 text-xs leading-4 text-muted tabular-nums">
          {lowerLimit !== null && <Figure at={from}>{lowerLimit}</Figure>}
          {upperLimit !== null && <Figure at={to}>{upperLimit}</Figure>}
        </div>
      )}
    </div>
  )
}

const Limit = ({ at }: { at: number }) => (
  <div className="absolute top-1 h-4 w-px -translate-x-1/2 bg-field" style={{ left: `${at}%` }} />
)

const Figure = ({ at, children }: { at: number; children: number }) => (
  <span className="absolute -translate-x-1/2" style={{ left: `${at}%` }}>
    {children}
  </span>
)

/** The gauge as the sign of the application, on the page where people sign in. */
export function SignGauge() {
  return (
    <div aria-hidden="true" className="relative mx-auto h-16 w-full max-w-md">
      <div
        className="absolute inset-x-0 top-6 h-4 opacity-50"
        style={{
          background: 'repeating-linear-gradient(90deg, var(--color-field) 0 1px, transparent 1px 5%)',
          maskImage: 'linear-gradient(90deg, transparent, #000 20% 80%, transparent)',
        }}
      />
      <div className="absolute inset-x-1/4 top-6 h-4 border-x-2 border-go bg-go/15" />
      <div className="needle-settles absolute top-2 left-1/2 h-12 w-1.5 -translate-x-1/2 rounded-full bg-accent" />
    </div>
  )
}
