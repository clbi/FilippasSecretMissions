import type { ReactNode } from 'react'
import './components.css'

type ScreenProps = {
  /** Sidans rubrik (h1). */
  title?: ReactNode
  /** Liten text ovanför rubriken, t.ex. "Uppdragskontroll". */
  kicker?: ReactNode
  /** Något till höger om rubriken, t.ex. en avatar. */
  aside?: ReactNode
  /** Knappar som ligger kvar längst ned på skärmen. */
  actions?: ReactNode
  /** Bred layout för storskärm (avslöjandet). */
  wide?: boolean
  children?: ReactNode
}

/** En helskärmsvy, mobil först. */
export function Screen({ title, kicker, aside, actions, wide, children }: ScreenProps) {
  return (
    <main className={['fsm-screen', wide && 'fsm-screen--wide'].filter(Boolean).join(' ')}>
      {(title || aside) && (
        <header className="fsm-screen__header">
          <div style={{ flex: 1 }}>
            {kicker && <p className="fsm-screen__kicker">{kicker}</p>}
            {title && <h1 className="fsm-screen__title">{title}</h1>}
          </div>
          {aside}
        </header>
      )}
      {children}
      {actions && <div className="fsm-screen__actions">{actions}</div>}
    </main>
  )
}

export function Card({
  title,
  icon,
  glow,
  children,
}: {
  title?: ReactNode
  icon?: ReactNode
  glow?: boolean
  children?: ReactNode
}) {
  return (
    <section className={['fsm-card', glow && 'fsm-card--glow'].filter(Boolean).join(' ')}>
      {title && (
        <h2 className="fsm-card__title">
          {icon && <span aria-hidden="true">{icon}</span>}
          {title}
        </h2>
      )}
      {children}
    </section>
  )
}

export function Stack({ children }: { children?: ReactNode }) {
  return <div className="fsm-stack">{children}</div>
}
