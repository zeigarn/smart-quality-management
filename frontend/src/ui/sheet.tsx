import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { t } from '../language'
import { Icon } from './icons'

interface SheetProps {
  title: string
  children: ReactNode
  /** Without it the person has to answer. */
  onClose?: () => void
  /** Hides the page behind it completely. */
  isPrivate?: boolean
}

/**
 * A form over the page. The browser keeps the keyboard inside it, closes it with Escape, and afterwards returns to the
 * button that opened it.
 */
export function Sheet({ title, onClose, isPrivate, children }: SheetProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  // A layout effect, because it has to close before it leaves the page. Only then does the focus go back.
  useLayoutEffect(() => {
    const element = dialog.current
    if (!element) return
    element.showModal()
    const first = element.querySelector<HTMLElement>('[data-first]')
    ;(first ?? element.querySelector<HTMLElement>('input, select, textarea'))?.focus()
    return () => {
      element.close()
      // The button may be gone, because it did its work.
      requestAnimationFrame(() => {
        if (document.activeElement === document.body) document.getElementById('main')?.focus({ preventScroll: true })
      })
    }
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-labelledby={heading}
      className={`sheet overflow-y-auto overscroll-contain ${isPrivate ? 'sheet-private' : ''}`}
      onCancel={(event) => {
        event.preventDefault()
        onClose?.()
      }}
    >
      <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-7">
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 id={heading} className="text-2xl">
            {title}
          </h2>
          {onClose && (
            <button
              type="button"
              aria-label={t.common.close}
              onClick={onClose}
              className="-m-1.5 grid size-11 place-items-center rounded-xl text-muted hover:bg-wash hover:text-ink"
            >
              <Icon name="close" />
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  )
}
