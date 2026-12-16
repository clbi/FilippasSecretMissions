import { useState } from 'react'
import { placeById, timeline } from '../content/places'
import { longDay, time } from '../format'
import { AppShell } from '../ui'
import { MapView } from './MapView'

export default function MapsApp({ onClose }: { onClose: () => void }) {
  const [sel, setSel] = useState<string | undefined>()
  return (
    <AppShell title="Kartor" onBack={onClose} tint="#2f9e6e">
      <MapView route={timeline.map((v) => v.place)} highlight={sel} markers={[{ place: 'varvet', color: '#d9534f', label: 'H' }]} />
      <h4 className="mg-section">Platshistorik · {longDay(timeline[1].from)}</h4>
      <ul className="mg-list">
        {timeline.map((v) => {
          const p = placeById(v.place)
          return (
            <li key={v.from}>
              <button
                type="button"
                className={`mg-row mg-row--button${sel === v.place ? ' is-selected' : ''}`}
                onClick={() => setSel(sel === v.place ? undefined : v.place)}
              >
                <span className="mg-time">
                  {time(v.from)}
                  {v.to ? `–${time(v.to)}` : ''}
                </span>
                <span className="mg-row__main">
                  <strong>{p.name}</strong>
                  <small className="mg-muted">{v.to ? p.address : `${p.address} · sista kända position`}</small>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </AppShell>
  )
}
