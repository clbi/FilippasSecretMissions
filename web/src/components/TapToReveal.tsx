import { useEffect, useState, type ReactNode } from 'react'
import './components.css'

/**
 * "Tryck för att visa": innehållet renderas bara medan det visas, och döljs
 * igen efter hideAfterMs eller vid nytt tryck. Används för deltagarens uppdrag.
 */
export function TapToReveal({
  children,
  hideAfterMs = 8000,
  label = 'Tryck för att visa',
  hint = 'Se till att ingen tittar! 🤫',
  onReveal,
}: {
  children: ReactNode
  hideAfterMs?: number
  label?: string
  hint?: string
  /** Anropas varje gång innehållet visas (t.ex. för att markera "har tittat"). */
  onReveal?: () => void
}) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open || hideAfterMs <= 0) return
    const t = window.setTimeout(() => setOpen(false), hideAfterMs)
    return () => window.clearTimeout(t)
  }, [open, hideAfterMs])

  // Dölj direkt om fliken byts eller telefonen låses.
  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === 'hidden') setOpen(false)
    }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [])

  const toggle = () => {
    if (!open) onReveal?.()
    setOpen(!open)
  }

  return (
    <button
      type="button"
      className={['fsm-reveal', open && 'fsm-reveal--open'].filter(Boolean).join(' ')}
      onClick={toggle}
      aria-expanded={open}
    >
      {open ? (
        <>
          <span className="fsm-reveal__content" aria-live="polite">
            {children}
          </span>
          <span className="fsm-reveal__hint">Tryck för att dölja 🙈</span>
          {hideAfterMs > 0 && (
            <span className="fsm-reveal__timer" style={{ animationDuration: `${hideAfterMs}ms` }} aria-hidden="true" />
          )}
        </>
      ) : (
        <>
          <span className="fsm-reveal__lock" aria-hidden="true">
            🔒
          </span>
          <span className="fsm-reveal__cta">{label}</span>
          <span className="fsm-reveal__hint">{hint}</span>
        </>
      )}
    </button>
  )
}
