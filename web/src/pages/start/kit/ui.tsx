// Små UI-byggstenar för ström G. När designsystemet (web/src/components) finns
// kan de här bytas mot det utan att sidorna ändras.
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import './kit.css'

export function Page({ children }: { children: ReactNode }) {
  return <main className="g-page">{children}</main>
}

export function Card({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <section className="g-card">
      {title && <h2>{title}</h2>}
      {children}
    </section>
  )
}

type Variant = 'primary' | 'secondary' | 'danger'

export function Button({
  variant = 'primary',
  small,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; small?: boolean }) {
  const cls = ['g-btn', variant !== 'primary' && variant, small && 'small', className].filter(Boolean).join(' ')
  return <button type="button" className={cls} {...rest} />
}

export function LinkButton({
  to,
  children,
  variant = 'primary',
}: {
  to: string
  children: ReactNode
  variant?: Variant
}) {
  return (
    <Link to={to} className={['g-btn', variant !== 'primary' && variant].filter(Boolean).join(' ')}>
      {children}
    </Link>
  )
}

export function ErrorText({ error }: { error: string | null }) {
  if (!error) return null
  return (
    <p className="g-error" role="alert">
      ⚠️ {error}
    </p>
  )
}

export function Loading() {
  return (
    <Page>
      <p className="g-lead" role="status">
        🛰️ Laddar …
      </p>
    </Page>
  )
}

/** Gör om ett fel till svensk text som kan visas. */
export function errorText(e: unknown): string {
  if (e instanceof Error && e.message) return e.message
  return 'Något gick fel. Försök igen.'
}
