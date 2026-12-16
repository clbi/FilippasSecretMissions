import { useEffect, useState, type ReactNode } from 'react'
import './components.css'

export type TimeLeft = { days: number; hours: number; minutes: number; seconds: number; total: number }

export function timeLeft(to: Date, now: Date = new Date()): TimeLeft {
  const total = Math.max(0, to.getTime() - now.getTime())
  const s = Math.floor(total / 1000)
  return {
    total,
    days: Math.floor(s / 86400),
    hours: Math.floor((s % 86400) / 3600),
    minutes: Math.floor((s % 3600) / 60),
    seconds: s % 60,
  }
}

/** Nedräkning till ett datum (ISO-sträng eller Date), uppdateras varje sekund. */
export function Countdown({
  to,
  doneText = 'Tiden är ute! ⏰',
  onDone,
  label,
}: {
  to: string | Date
  doneText?: ReactNode
  onDone?: () => void
  /** Text för skärmläsare, t.ex. "Tid kvar till Krismötet". */
  label?: string
}) {
  const target = typeof to === 'string' ? new Date(to) : to
  const [now, setNow] = useState(() => new Date())
  const left = timeLeft(target, now)

  useEffect(() => {
    if (left.total <= 0) return
    const t = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(t)
  }, [left.total <= 0]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (left.total <= 0) onDone?.()
  }, [left.total <= 0]) // eslint-disable-line react-hooks/exhaustive-deps

  if (left.total <= 0) {
    return <div className="fsm-countdown--done">{doneText}</div>
  }

  const units: [number, string][] = [
    [left.days, left.days === 1 ? 'dag' : 'dagar'],
    [left.hours, 'tim'],
    [left.minutes, 'min'],
    [left.seconds, 'sek'],
  ]
  const shown = left.days > 0 ? units : units.slice(1)
  const spoken = `${left.days} dagar, ${left.hours} timmar och ${left.minutes} minuter kvar`

  return (
    <div className="fsm-countdown" role="timer" aria-label={label ? `${label}: ${spoken}` : spoken}>
      {shown.map(([v, l]) => (
        <div className="fsm-countdown__unit" key={l} aria-hidden="true">
          <span className="fsm-countdown__value">{String(v).padStart(2, '0')}</span>
          <span className="fsm-countdown__label">{l}</span>
        </div>
      ))}
    </div>
  )
}
