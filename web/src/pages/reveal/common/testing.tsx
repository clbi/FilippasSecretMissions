// Testhjälp för ström H: falsk fetch med svar per "METOD sökväg".
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { PlayerPublic } from '../../../api/client'

type Reply = { status?: number; body?: unknown } | ((body: unknown) => { status?: number; body?: unknown })
export type Calls = { method: string; path: string; body: unknown }[]

export function mockApi(routes: Record<string, Reply>) {
  const calls: Calls = []
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    const method = init?.method ?? 'GET'
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    calls.push({ method, path, body })
    const r = routes[`${method} ${path}`]
    if (!r) return new Response(JSON.stringify({ message: `saknas: ${method} ${path}` }), { status: 404 })
    const { status = 200, body: out } = typeof r === 'function' ? r(body) : r
    if (status === 204) return new Response(null, { status })
    return new Response(JSON.stringify(out ?? null), { status, headers: { 'Content-Type': 'application/json' } })
  })
  vi.stubGlobal('fetch', fetchMock)
  return calls
}

export function renderAt(path: string, pattern: string, page: ReactElement) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={pattern} element={page} />
        <Route path="*" element={<div>annan sida</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

export const player = (id: string, name: string, isHost = false): PlayerPublic => ({
  id,
  name,
  isHost,
  avatar: { color: 'red', hat: 'none', emoji: '🚀' },
})
