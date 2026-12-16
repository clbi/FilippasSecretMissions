/** Värde till <input type="datetime-local"> i lokal tid. */
export function toLocalInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

export function fromLocalInput(v: string) {
  return new Date(v).toISOString()
}

const fmt = new Intl.DateTimeFormat('sv-SE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
export const formatDate = (iso: string) => fmt.format(new Date(iso))

/** "2 dagar 3 tim", "4 tim 12 min", "5 min 3 s" */
export function formatCountdown(ms: number) {
  if (ms <= 0) return 'Tiden är ute!'
  const s = Math.floor(ms / 1000)
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (d > 0) return `${d} ${d === 1 ? 'dag' : 'dagar'} ${h} tim`
  if (h > 0) return `${h} tim ${m} min`
  return `${m} min ${s % 60} s`
}

export const phaseLabel: Record<string, string> = {
  lobby: 'Väntar på start',
  active: 'Uppdragen pågår',
  judging: 'Spelledaren bedömer',
  reveal: 'Avslöjande',
  finished: 'Avslutat',
}

export const levelLabel: Record<string, string> = { easy: 'Lätt', medium: 'Medel', hard: 'Svår' }
export const categoryLabel: Record<string, string> = { say: '💬 Säga något', do: '🤸 Göra något' }
