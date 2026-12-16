import { places } from '../content/places'

type Marker = { place: string; color: string; label?: string }

/** Påhittad karta över Ekhamn. */
export function MapView({ route, markers, highlight }: { route?: string[]; markers?: Marker[]; highlight?: string }) {
  const pos = (id: string) => places.find((p) => p.id === id)!
  return (
    <svg className="mg-map" viewBox="0 0 360 420" role="img" aria-label="Karta över Ekhamn">
      <rect width="360" height="420" fill="#e8e4d8" />
      <path d="M0 0h70c-20 60 30 90 0 150 -25 50 40 100 0 160 -20 40 10 70 -10 110H0z" fill="#9cc7e4" />
      <text x="14" y="230" fill="#4d7fa3" fontSize="11" fontStyle="italic" transform="rotate(-80 14 230)">
        Ekviken
      </text>
      <g stroke="#fff" strokeWidth="7" fill="none" strokeLinecap="round">
        <path d="M84 118 L132 190 L168 232 L226 170 L268 92" />
        <path d="M132 190 L92 300" />
        <path d="M168 232 L300 338" />
        <path d="M92 300 L200 320 L300 338" />
        <path d="M150 206 L226 170" />
      </g>
      <g fill="#7a7466" fontSize="9">
        <text x="190" y="292" transform="rotate(38 190 292)">Strandvägen</text>
        <text x="100" y="250" transform="rotate(-70 100 250)">Varvsvägen</text>
        <text x="138" y="176" transform="rotate(55 138 176)">Hamngatan</text>
      </g>
      {route && route.length > 1 && (
        <polyline
          points={route.map((id) => `${pos(id).x},${pos(id).y}`).join(' ')}
          fill="none"
          stroke="#3a7bd5"
          strokeWidth="3"
          strokeDasharray="6 5"
          opacity="0.8"
        />
      )}
      {places.map((p) => (
        <g key={p.id} opacity={highlight && highlight !== p.id ? 0.45 : 1}>
          <circle cx={p.x} cy={p.y} r={highlight === p.id ? 9 : 6} fill="#555" stroke="#fff" strokeWidth="2" />
          <text x={p.x + 10} y={p.y + 4} fontSize="10" fill="#333" fontWeight={highlight === p.id ? 700 : 400}>
            {p.name}
          </text>
        </g>
      ))}
      {markers?.map((m, i) => (
        <g key={m.place + i}>
          <circle cx={pos(m.place).x + i * 4} cy={pos(m.place).y - 14} r="9" fill={m.color} stroke="#fff" strokeWidth="2" />
          {m.label && (
            <text x={pos(m.place).x + i * 4} y={pos(m.place).y - 10.5} fontSize="10" fill="#fff" textAnchor="middle" fontWeight="700">
              {m.label}
            </text>
          )}
        </g>
      ))}
    </svg>
  )
}
