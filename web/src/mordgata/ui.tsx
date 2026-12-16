import type { ReactNode } from 'react'
import type { Picture } from './content/types'

/** Ram för en app: rubrik, tillbakaknapp och rullbar yta. */
export function AppShell({
  title,
  onBack,
  backLabel = 'Hem',
  right,
  tabs,
  children,
  tint,
}: {
  title: ReactNode
  onBack: () => void
  backLabel?: string
  right?: ReactNode
  tabs?: ReactNode
  children: ReactNode
  tint?: string
}) {
  return (
    <section className="mg-app" style={tint ? ({ '--tint': tint } as React.CSSProperties) : undefined}>
      <header className="mg-app__bar">
        <button type="button" className="mg-app__back" onClick={onBack}>
          ‹ {backLabel}
        </button>
        <h2 className="mg-app__title">{title}</h2>
        <div className="mg-app__right">{right}</div>
      </header>
      {tabs && <div className="mg-tabs">{tabs}</div>}
      <div className="mg-app__body">{children}</div>
    </section>
  )
}

export function Tab({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={`mg-tab${active ? ' is-active' : ''}`} onClick={onClick} aria-pressed={active}>
      {children}
    </button>
  )
}

/** En bild i telefonen: ett illustrerat kort med en kort beskrivning. */
export function PictureCard({ picture, compact }: { picture: Picture; compact?: boolean }) {
  return (
    <figure className={`mg-picture mg-tone-${picture.tone}${compact ? ' mg-picture--compact' : ''}`}>
      <div className="mg-picture__art" aria-hidden="true">
        <span>{picture.icon}</span>
      </div>
      {!compact && <figcaption className="mg-picture__desc">{picture.desc}</figcaption>}
    </figure>
  )
}

export function Initials({ name, color, size = 40 }: { name: string; color?: string; size?: number }) {
  const parts = name.replace(/[^\p{L} ]/gu, '').trim().split(/\s+/)
  const text = ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
  return (
    <span
      className="mg-initials"
      style={{ width: size, height: size, fontSize: size * 0.4, background: color ?? colorFor(name) }}
      aria-hidden="true"
    >
      {text || '?'}
    </span>
  )
}

const palette = ['#5a7aa8', '#c2577a', '#5aa28e', '#d1923f', '#6b5aa8', '#c94b3d', '#3a9ad9', '#7a8a3a', '#8a6a4f']
export function colorFor(name: string) {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return palette[h % palette.length]
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="mg-empty">{children}</p>
}
