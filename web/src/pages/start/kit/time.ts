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

export const phaseLabel: Record<string, string> = {
  lobby: 'Väntar på start',
  active: 'Uppdragen pågår',
  judging: 'Spelledaren bedömer',
  reveal: 'Avslöjande',
  finished: 'Avslutat',
}

export const levelLabel: Record<string, string> = { easy: 'Lätt', medium: 'Medel', hard: 'Svår' }
export const categoryLabel: Record<string, string> = { say: '💬 Säga något', do: '🤸 Göra något' }
