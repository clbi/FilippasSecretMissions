import type { ButtonHTMLAttributes, ReactNode } from 'react'
import './components.css'

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost'

type Options = { variant?: ButtonVariant; large?: boolean; block?: boolean }

/** Klassnamn för knappstil, t.ex. för en <Link> som ska se ut som en knapp. */
export function buttonClass({ variant = 'primary', large, block }: Options = {}) {
  return ['fsm-btn', `fsm-btn--${variant}`, large && 'fsm-btn--large', block && 'fsm-btn--block']
    .filter(Boolean)
    .join(' ')
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> &
  Options & {
    /** Emoji eller ikon som visas före texten (barnvänligt: ikon bredvid all text). */
    icon?: ReactNode
  }

/** Stor, tydlig knapp (minst 56 px hög). */
export function Button({ variant, large, block, icon, className, children, type = 'button', ...rest }: Props) {
  return (
    <button type={type} className={[buttonClass({ variant, large, block }), className].filter(Boolean).join(' ')} {...rest}>
      {icon && (
        <span className="fsm-btn__icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <span>{children}</span>
    </button>
  )
}
