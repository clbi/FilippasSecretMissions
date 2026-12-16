import { useEffect, useRef } from 'react'

/** Lyssnar på spelets SSE-händelser och anropar `onEvent` med händelsens namn. */
export function useGameEvents(code: string | undefined, onEvent: (name: string) => void) {
  const cb = useRef(onEvent)
  cb.current = onEvent
  useEffect(() => {
    if (!code || typeof EventSource === 'undefined') return
    const es = new EventSource(`/api/games/${code}/events`)
    const names = ['phase', 'players', 'stats', 'reveal']
    const handlers = names.map((n) => {
      const h = () => cb.current(n)
      es.addEventListener(n, h)
      return [n, h] as const
    })
    return () => {
      handlers.forEach(([n, h]) => es.removeEventListener(n, h))
      es.close()
    }
  }, [code])
}
