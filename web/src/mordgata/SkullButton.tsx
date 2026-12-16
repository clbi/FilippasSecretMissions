import { Link, useLocation } from 'react-router-dom'
import { Skull } from './Skull'
import './skull-button.css'

/** Liten dödskalle uppe i högra hörnet på alla sidor. Leder till mordgåtan. */
export function SkullButton() {
  const { pathname } = useLocation()
  if (pathname.startsWith('/mordgata') || pathname.startsWith('/master')) return null
  return (
    <Link to="/mordgata" className="mg-skull-button" aria-label="Mordgåtan" title="Mordgåtan">
      <Skull size={24} />
    </Link>
  )
}
