import { useState } from 'react'
import { placeById, shared } from '../content/places'
import { stamp } from '../format'
import { AppShell } from '../ui'
import { MapView } from './MapView'

export default function FindApp({ onClose }: { onClose: () => void }) {
  const [sel, setSel] = useState<string | null>(null)
  const person = shared.find((p) => p.name === sel)
  const lastPlace = (p: (typeof shared)[number]) => p.visits[p.visits.length - 1]

  return (
    <AppShell title="Hitta" onBack={onClose} tint="#3ab0a2">
      <MapView
        markers={shared.map((p) => ({ place: lastPlace(p).place, color: p.color, label: p.name[0] }))}
        highlight={person ? lastPlace(person).place : undefined}
      />
      <p className="mg-muted mg-small mg-pad">Personer som delar sin plats med dig. Tryck för att se tidslinjen.</p>
      <ul className="mg-list">
        {shared.map((p) => (
          <li key={p.name}>
            <button type="button" className="mg-row mg-row--button" onClick={() => setSel(sel === p.name ? null : p.name)}>
              <span className="mg-dot" style={{ background: p.color }} />
              <span className="mg-row__main">
                <strong>{p.name}</strong>
                <small className="mg-muted">
                  {placeById(lastPlace(p).place).name} · {lastPlace(p).to ? `uppdaterad ${stamp(lastPlace(p).to!)}` : 'nu'}
                </small>
              </span>
            </button>
            {sel === p.name && (
              <ul className="mg-sublist">
                {p.visits.map((v) => (
                  <li key={v.from}>
                    {stamp(v.from)}
                    {v.to ? ` – ${stamp(v.to)}` : ' – nu'}: <strong>{placeById(v.place).name}</strong>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </AppShell>
  )
}
