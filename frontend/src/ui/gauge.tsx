interface Limits {
  lowerLimit: number | null
  upperLimit: number | null
}

export function isWithin(value: number, { lowerLimit, upperLimit }: Limits) {
  return (lowerLimit === null || value >= lowerLimit) && (upperLimit === null || value <= upperLimit)
}

/**
 * Where a value lies between its limits, like the needle of a dial gauge. The middle half is the tolerance. A value
 * far outside stays at the edge.
 */
export function needlePosition(value: number, { lowerLimit, upperLimit }: Limits) {
  if (lowerLimit !== null && upperLimit !== null) {
    if (lowerLimit === upperLimit) return value === lowerLimit ? 50 : value < lowerLimit ? 4 : 96
    const share = (value - lowerLimit) / (upperLimit - lowerLimit)
    return Math.min(97, Math.max(3, 25 + share * 50))
  }
  // With one limit there is no scale, only a right and a wrong side.
  const inside = isWithin(value, { lowerLimit, upperLimit })
  if (lowerLimit !== null) return inside ? 65 : 10
  return inside ? 35 : 90
}

/** Only a picture. The text beside it says the same. */
export function Gauge({ value, limits }: { value: number | null; limits: Limits }) {
  const from = limits.lowerLimit === null ? 0 : 25
  const to = limits.upperLimit === null ? 100 : 75
  const within = value !== null && isWithin(value, limits)
  return (
    <div aria-hidden="true" className="relative h-4">
      <div className="absolute inset-x-0 top-1.5 h-1 rounded-full bg-line" />
      <div
        className={`absolute top-1.5 h-1 transition-colors ${value === null ? 'bg-field/45' : 'bg-go/45'}`}
        style={{ left: `${from}%`, right: `${100 - to}%` }}
      />
      {limits.lowerLimit !== null && <Limit at={from} />}
      {limits.upperLimit !== null && <Limit at={to} />}
      {value !== null && (
        <div
          className={`absolute top-0 h-4 w-1.5 -translate-x-1/2 rounded-full ring-2 ring-paper transition-[left,background-color] duration-500 ease-settle ${within ? 'bg-go' : 'bg-stop'}`}
          style={{ left: `${needlePosition(value, limits)}%` }}
        />
      )}
    </div>
  )
}

const Limit = ({ at }: { at: number }) => (
  <div className="absolute top-0.5 h-3 w-px -translate-x-1/2 bg-field" style={{ left: `${at}%` }} />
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
