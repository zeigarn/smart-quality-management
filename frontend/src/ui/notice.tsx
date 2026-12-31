import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { t } from '../language'
import { Icon } from './icons'

const Notify = createContext<(text: string) => void>(() => {})

/** Says for a few seconds that something was done, to the eye and to a screen reader. */
export const useNotify = () => useContext(Notify)

export function Notices({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<{ text: string } | null>(null)
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 5000)
    return () => clearTimeout(timer)
  }, [notice])
  return (
    <Notify value={(text) => setNotice({ text })}>
      {children}
      <div
        role="status"
        aria-label={t.layout.notice}
        className="pointer-events-none fixed inset-x-4 top-[calc(env(safe-area-inset-top)+0.75rem)] z-30 flex justify-center"
      >
        {notice && (
          <p className="flex items-center gap-2 rounded-xl bg-ink py-2.5 pr-5 pl-4 font-medium text-ground shadow-sheet">
            <Icon name="check" className="size-4.5" />
            {notice.text}
          </p>
        )}
      </div>
    </Notify>
  )
}
