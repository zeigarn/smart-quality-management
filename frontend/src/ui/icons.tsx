import type { ReactNode } from 'react'

/** Drawn on a grid of 20 with one line width. They repeat a word and never stand alone. */
const paths = {
  today: (
    <path d="M3.5 8h13M6.5 2.5v3M13.5 2.5v3M5 4h10a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 15 17H5a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 5 4Zm2 8 2 2 4-4" />
  ),
  lots: <path d="m10 2.5 6.5 3.6v7.8L10 17.5l-6.5-3.6V6.1L10 2.5Zm0 7.5 6.5-3.9M10 10v7.5M10 10 3.5 6.1" />,
  nonconformities: (
    <path d="M10 7v4m0 2.6v.1M8.7 3.4 2.6 14a1.5 1.5 0 0 0 1.3 2.3h12.2a1.5 1.5 0 0 0 1.3-2.3L11.3 3.4a1.5 1.5 0 0 0-2.6 0Z" />
  ),
  actions: <path d="M16.5 10a6.5 6.5 0 1 1-2-4.7M16.5 3v3.2h-3.2M7.5 10l2 2 3.5-3.7" />,
  products: <path d="M2.5 12.5v-5h15v5h-15Zm3-5v2.4m3-2.4v1.6m3-1.6v2.4m3-2.4v1.6" />,
  defects: <path d="M3 3.5h6.2L17 11.3a1.4 1.4 0 0 1 0 2L12.8 17a1.4 1.4 0 0 1-2 0L3 9.7V3.5Zm3.6 3.6v.1" />,
  reports: <path d="M3 16.5h14M5.5 13.5V10m4.5 3.5v-9m4.5 9V7.5" />,
  accounts: <path d="M10 10a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 10 10Zm-6 6.5c.5-2.7 2.9-4.2 6-4.2s5.5 1.5 6 4.2" />,
  audit: <path d="M10 5.8V10l2.8 1.8M3.5 10a6.5 6.5 0 1 0 2-4.7M3.5 3v3.2h3.2" />,
  more: <path d="M4 6h12M4 10h12M4 14h12" />,
  next: <path d="m8 5 5 5-5 5" />,
  down: <path d="m5 8 5 5 5-5" />,
  back: <path d="m12 5-5 5 5 5" />,
  close: <path d="m5.5 5.5 9 9m0-9-9 9" />,
  check: <path d="m4.5 10.5 3.5 3.5 7.5-8" />,
  search: <path d="M9 14.5A5.5 5.5 0 1 0 9 3.5a5.5 5.5 0 0 0 0 11Zm4-1.5 3.5 3.5" />,
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof paths

export function Icon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      {paths[name]}
    </svg>
  )
}

/** A Q for quality. Its tail is the needle of a dial gauge. */
export const Sign = ({ className }: { className: string }) => (
  <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="8" className={className}>
    <path d="M47 41a22 22 0 1 0-6 6M33 33l25 25" />
  </svg>
)
