import { useMemo } from 'react'
import './components.css'

/** Snöfall i bakgrunden (jultemat). Bara CSS-animation, stängs av vid "minska rörelse". */
export function Snowfall({ flakes = 40 }: { flakes?: number }) {
  const list = useMemo(
    () =>
      Array.from({ length: flakes }, (_, i) => ({
        left: `${(i * 97) % 100}%`,
        size: 8 + ((i * 37) % 14),
        duration: 9 + ((i * 53) % 12),
        delay: -((i * 29) % 20),
        char: i % 3 === 0 ? '❄' : '•',
      })),
    [flakes],
  )
  return (
    <div className="fsm-snow" aria-hidden="true">
      {list.map((f, i) => (
        <span
          key={i}
          className="fsm-snow__flake"
          style={{
            left: f.left,
            fontSize: f.size,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
          }}
        >
          {f.char}
        </span>
      ))}
    </div>
  )
}
