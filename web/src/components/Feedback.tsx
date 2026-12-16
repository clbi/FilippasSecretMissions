import type { ReactNode } from 'react'
import './components.css'

type Tone = 'info' | 'warning' | 'danger' | 'success'
const toneIcon: Record<Tone, string> = { info: '📡', warning: '⚠️', danger: '🚨', success: '✅' }

/** Meddelanderuta med ikon. danger/warning läses upp direkt av skärmläsare. */
export function Notice({ tone = 'info', icon, children }: { tone?: Tone; icon?: ReactNode; children: ReactNode }) {
  return (
    <div
      className={`fsm-notice fsm-notice--${tone}`}
      role={tone === 'danger' || tone === 'warning' ? 'alert' : 'status'}
    >
      <span className="fsm-notice__icon" aria-hidden="true">
        {icon ?? toneIcon[tone]}
      </span>
      <div>{children}</div>
    </div>
  )
}

export function Badge({
  tone,
  icon,
  children,
}: {
  tone?: 'primary' | 'warning' | 'danger'
  icon?: ReactNode
  children: ReactNode
}) {
  return (
    <span className={['fsm-badge', tone && `fsm-badge--${tone}`].filter(Boolean).join(' ')}>
      {icon && <span aria-hidden="true">{icon}</span>}
      {children}
    </span>
  )
}

/** Stor siffra med etikett, t.ex. gruppens totala antal utföranden. */
export function Stat({ value, label }: { value: ReactNode; label: ReactNode }) {
  return (
    <div className="fsm-stat">
      <span className="fsm-stat__value">{value}</span>
      <span className="fsm-stat__label">{label}</span>
    </div>
  )
}

/** Förloppsmätare, t.ex. mot målet "minst N gånger". */
export function ProgressBar({ value, max, label }: { value: number; max: number; label?: ReactNode }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0
  return (
    <div className="fsm-progress">
      <div className="fsm-progress__label">
        <span>{label}</span>
        <span>
          {value} av {max}
        </span>
      </div>
      <div
        className="fsm-progress__track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.min(value, max)}
        aria-label={typeof label === 'string' ? label : 'Förlopp'}
      >
        <div className="fsm-progress__bar" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

/** Laddar: en planet som snurrar. */
export function Spinner({ label = 'Laddar…' }: { label?: string }) {
  return (
    <div role="status" style={{ textAlign: 'center', padding: 24 }}>
      <span className="fsm-spinner" aria-hidden="true">
        🪐
      </span>
      <span className="fsm-sr-only">{label}</span>
    </div>
  )
}
