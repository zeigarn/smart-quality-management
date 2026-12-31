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
    <div aria-hidden="true" className="relative mt-1.5 h-2.5">
      <div className="absolute inset-x-0 top-1 h-0.5 bg-line" />
      <div
        className="absolute top-0.5 h-1.5 bg-go-wash ring-1 ring-go/50"
        style={{ left: `${from}%`, right: `${100 - to}%` }}
      />
      {value !== null && (
        <div
          className={`absolute top-0 h-2.5 w-1 -translate-x-1/2 rounded-sm transition-[left] ${within ? 'bg-go' : 'bg-stop'}`}
          style={{ left: `${needlePosition(value, limits)}%` }}
        />
      )}
    </div>
  )
}
