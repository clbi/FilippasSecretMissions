// Uppdragsbanken i lobbyn: välja bort uppdrag och lägga till egna.
import { useState, type FormEvent } from 'react'
import { api, type Schemas } from '../../api/client'
import { categoryLabel, levelLabel } from '../start/kit/time'
import { Button, Card, ErrorText, errorText } from '../start/kit/ui'

type HostMission = Schemas['HostMission']
type Category = Schemas['Category']
type Level = Schemas['Level']

export function MissionsCard({
  code,
  excludedCount,
  customCount,
  onChanged,
}: {
  code: string
  excludedCount: number
  customCount: number
  onChanged: () => void
}) {
  const [missions, setMissions] = useState<HostMission[] | null>(null)
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState('')
  const [text, setText] = useState('')
  const [category, setCategory] = useState<Category>('do')
  const [level, setLevel] = useState<Level>('easy')
  const [error, setError] = useState<string | null>(null)

  async function load() {
    try {
      setMissions(await api<HostMission[]>(`/api/host/${code}/missions`, { hostCode: code }))
    } catch (e) {
      setError(errorText(e))
    }
  }

  async function toggle() {
    if (!open && !missions) await load()
    setOpen(!open)
  }

  async function add(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (text.trim().length < 3) return setError('Skriv minst 3 tecken.')
    try {
      const body: Schemas['NewMission'] = { text: text.trim(), category, level }
      const m = await api<HostMission>(`/api/host/${code}/missions`, { body, hostCode: code })
      setMissions((prev) => (prev ? [m, ...prev] : [m]))
      setText('')
      onChanged()
    } catch (err) {
      setError(errorText(err))
    }
  }

  async function setExcluded(m: HostMission, excluded: boolean) {
    try {
      await api(`/api/host/${code}/missions/${encodeURIComponent(m.id)}`, { method: 'PATCH', body: { excluded }, hostCode: code })
      setMissions((prev) => prev?.map((x) => (x.id === m.id ? { ...x, excluded } : x)) ?? null)
      onChanged()
    } catch (err) {
      setError(errorText(err))
    }
  }

  async function remove(m: HostMission) {
    try {
      await api(`/api/host/${code}/missions/${encodeURIComponent(m.id)}`, { method: 'DELETE', hostCode: code })
      setMissions((prev) => prev?.filter((x) => x.id !== m.id) ?? null)
      onChanged()
    } catch (err) {
      setError(errorText(err))
    }
  }

  const q = filter.trim().toLowerCase()
  const shown = (missions ?? []).filter((m) => !q || m.text.toLowerCase().includes(q))
  const custom = shown.filter((m) => m.custom)
  const bank = shown.filter((m) => !m.custom).slice(0, 100)

  return (
    <Card title="📚 Uppdragen">
      <p className="g-muted">
        ✍️ {customCount} egna · 🚫 {excludedCount} bortvalda. Egna uppdrag som du skriver får du aldrig själv.
      </p>
      <form onSubmit={add} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label className="g-field">
          Lägg till ett eget uppdrag
          <textarea className="g-textarea" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} placeholder="Säg ordet ”banan” tre gånger under middagen" />
        </label>
        <div className="g-row">
          <select className="g-select" aria-label="Kategori" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
            <option value="say">💬 Säga något</option>
            <option value="do">🤸 Göra något</option>
          </select>
          <select className="g-select" aria-label="Nivå" value={level} onChange={(e) => setLevel(e.target.value as Level)}>
            <option value="easy">Lätt</option>
            <option value="medium">Medel</option>
            <option value="hard">Svår</option>
          </select>
        </div>
        <Button type="submit" variant="secondary">
          ➕ Lägg till
        </Button>
      </form>
      <ErrorText error={error} />
      <Button variant="secondary" onClick={toggle} aria-expanded={open}>
        {open ? 'Dölj uppdragslistan' : '📖 Visa och välj bort uppdrag'}
      </Button>
      {open && missions && (
        <>
          <input className="g-input" placeholder="Sök uppdrag" aria-label="Sök uppdrag" value={filter} onChange={(e) => setFilter(e.target.value)} />
          {custom.length > 0 && (
            <ul className="g-list" aria-label="Egna uppdrag">
              {custom.map((m) => (
                <li key={m.id}>
                  <span>
                    ✍️ {m.text} <small>({categoryLabel[m.category]}, {levelLabel[m.level]})</small>
                  </span>
                  <Button small variant="secondary" onClick={() => remove(m)} aria-label={`Ta bort ${m.text}`}>
                    🗑️
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <ul className="g-list" aria-label="Uppdragsbanken">
            {bank.map((m) => (
              <li key={m.id} style={{ opacity: m.excluded ? 0.5 : 1 }}>
                <span style={{ textDecoration: m.excluded ? 'line-through' : 'none' }}>{m.text}</span>
                <Button small variant="secondary" onClick={() => setExcluded(m, !m.excluded)} aria-label={m.excluded ? `Ta tillbaka ${m.text}` : `Välj bort ${m.text}`}>
                  {m.excluded ? '↩️' : '🚫'}
                </Button>
              </li>
            ))}
          </ul>
          {shown.filter((m) => !m.custom).length > bank.length && <p className="g-muted">Visar 100 uppdrag. Sök för att hitta fler.</p>}
        </>
      )}
    </Card>
  )
}
