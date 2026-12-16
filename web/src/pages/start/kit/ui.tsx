// Tunna omslag runt designsystemet (web/src/components) för sidorna i ström G.
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button as DsButton, buttonClass, Card as DsCard, Notice, Screen, Spinner } from '../../../components'
import './kit.css'

type Variant = 'primary' | 'secondary' | 'danger'

export function Page({ children }: { children: ReactNode }) {
  return (
    <Screen>
      <div className="g-page">{children}</div>
    </Screen>
  )
}

export function Card({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <DsCard title={title}>
      <div className="g-card-body">{children}</div>
    </DsCard>
  )
}

export function Button({
  variant = 'primary',
  small,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; small?: boolean }) {
  return <DsButton variant={variant} block={!small} {...rest} />
}

export function LinkButton({ to, children, variant = 'primary' }: { to: string; children: ReactNode; variant?: Variant }) {
  return (
    <Link to={to} className={buttonClass({ variant, block: true })}>
      {children}
    </Link>
  )
}

/** Knappstil för vanliga <a>-länkar (t.ex. sms:). */
export const anchorButtonClass = (variant: Variant = 'secondary') => buttonClass({ variant, block: true })

export function ErrorText({ error }: { error: string | null }) {
  if (!error) return null
  return <Notice tone="danger">{error}</Notice>
}

export function Loading() {
  return (
    <Screen>
      <Spinner label="Laddar …" />
    </Screen>
  )
}

/** Gör om ett fel till svensk text som kan visas. */
export function errorText(e: unknown): string {
  if (e instanceof Error && e.message) return e.message
  return 'Något gick fel. Försök igen.'
}
