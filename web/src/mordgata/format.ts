// Tidsformat för telefonen. Alla tider i innehållet är svensk tid utan tidszon.

const months = ['jan', 'feb', 'mars', 'apr', 'maj', 'juni', 'juli', 'aug', 'sep', 'okt', 'nov', 'dec']
const weekdays = ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag']

/** Dagen då telefonen hittades. "I dag" i telefonen är 13 december. */
export const PHONE_TODAY = '2026-12-13'

export const time = (at: string) => at.slice(11, 16).replace(':', '.')

export function day(at: string) {
  const d = at.slice(0, 10)
  if (d === PHONE_TODAY) return 'i dag'
  if (d === '2026-12-12') return 'i går'
  const [y, m, dd] = d.split('-').map(Number)
  return `${dd} ${months[m - 1]}${y !== 2026 ? ` ${y}` : ''}`
}

export function longDay(at: string) {
  const [y, m, d] = at.slice(0, 10).split('-').map(Number)
  const wd = weekdays[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  return `${wd} ${d} ${months[m - 1]}`
}

/** "i går 22.41" eller "3 nov 07.05". */
export const stamp = (at: string) => `${day(at)} ${time(at)}`

export const byNewest = <T extends { at: string }>(a: T, b: T) => b.at.localeCompare(a.at)

export const kr = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(n).toLocaleString('sv-SE')} kr`

/** Lösningstid i läsbar form, t.ex. "2 d 3 tim", "3 tim 12 min" eller "4 min 9 s". */
export function duration(seconds: number) {
  const s = Math.max(0, Math.floor(seconds))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (d > 0) return `${d} d ${h} tim`
  if (h > 0) return `${h} tim ${m} min`
  if (m > 0) return `${m} min ${s % 60} s`
  return `${s} s`
}
