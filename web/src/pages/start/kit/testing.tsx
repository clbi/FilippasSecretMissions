// Testhjälp: falsk fetch per sökväg och rendering i en router.
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { vi } from 'vitest'

type Handler = { status?: number; body?: unknown } | ((init: RequestInit | undefined) => { status?: number; body?: unknown })
export type Calls = { method: string; path: string; body: unknown; auth?: string }[]

/** `routes` nycklas med "METOD /sökväg". */
export function mockApi(routes: Record<string, Handler>) {
  const calls: Calls = []
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    const method = init?.method ?? 'GET'
    const headers = (init?.headers ?? {}) as Record<string, string>
    calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined, auth: headers.Authorization })
    const h = routes[`${method} ${path}`]
    const r = typeof h === 'function' ? h(init) : h
    const status = r ? (r.status ?? 200) : 404
    const body = r ? r.body : { message: 'Finns inte' }
    return new Response(status === 204 ? null : JSON.stringify(body ?? null), { status, headers: { 'Content-Type': 'application/json' } })
  })
  vi.stubGlobal('fetch', fetchMock)
  return calls
}

function Where() {
  const l = useLocation()
  return <div data-testid="location">{l.pathname}</div>
}

export function renderAt(path: string, pattern: string, element: ReactNode) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={pattern} element={element} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

export const player = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  avatar: { color: 'red', hat: 'none', emoji: '' },
  isHost: false,
  ...extra,
})

export const game = (phase: string, players: unknown[] = []) => ({
  code: 'RYMD7K',
  name: 'Julveckan',
  startsAt: '2026-12-16T10:00:00Z',
  endsAt: '2026-12-23T10:00:00Z',
  phase,
  theme: 'christmas',
  difficulty: 'easy',
  goalCount: 3,
  players,
  maxPlayers: 10,
})
