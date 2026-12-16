import { act, fireEvent, screen } from '@testing-library/react'
import { hostKey } from '../../api/client'
import { game, mockApi, player, renderAt } from '../start/kit/testing'
import HostPage from './HostPage'

beforeEach(() => localStorage.clear())

const hp = (id: string, name: string, seen: boolean, guesses: number) => player(id, name, { hasSeenMission: seen, guessesMade: guesses })

function view(phase: string, players: unknown[]) {
  return { game: game(phase, players), players, excludedCount: 2, customMissionCount: 1 }
}

test('nyckeln i länken sparas, tas bort ur adressen och skickas som Bearer', async () => {
  window.history.replaceState(null, '', '/h/RYMD7K#spelledarnyckel')
  const calls = mockApi({
    'GET /api/host/RYMD7K': { body: view('lobby', [hp('p1', 'Kalle', false, 0)]) },
    'GET /api/games/RYMD7K/me': { status: 401, body: { message: 'Inte inloggad' } },
  })
  renderAt('/h/RYMD7K', '/h/:code', <HostPage />)
  expect(await screen.findByText('RYMD7K')).toBeInTheDocument()
  expect(hostKey.get('RYMD7K')).toBe('spelledarnyckel')
  expect(window.location.hash).toBe('')
  expect(calls[0].auth).toBe('Bearer spelledarnyckel')
  // För få deltagare: starta går inte
  expect(screen.getByText(/Det fattas 2/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Starta spelet/ })).toBeDisabled()
  expect(screen.getByRole('link', { name: 'Gå med i spelet' })).toBeInTheDocument()
})

test('starta kräver två tryck', async () => {
  hostKey.set('RYMD7K', 'k')
  const players = [hp('p1', 'A', false, 0), hp('p2', 'B', false, 0), hp('p3', 'C', false, 0)]
  const calls = mockApi({
    'GET /api/host/RYMD7K': { body: view('lobby', players) },
    'GET /api/games/RYMD7K/me': { body: { player: players[0], gameCode: 'RYMD7K' } },
    'POST /api/host/RYMD7K/start': { status: 204 },
  })
  renderAt('/h/RYMD7K', '/h/:code', <HostPage />)
  fireEvent.click(await screen.findByRole('button', { name: /Starta spelet/ }))
  expect(calls.some((c) => c.path.endsWith('/start'))).toBe(false)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /Säker\? Tryck igen/ }))
  })
  expect(calls.find((c) => c.path.endsWith('/start'))?.auth).toBe('Bearer k')
})

test('under spelet syns bara status, aldrig uppdrag eller gissningar', async () => {
  hostKey.set('RYMD7K', 'k')
  const calls = mockApi({
    'GET /api/host/RYMD7K': { body: view('active', [hp('p1', 'Kalle', true, 2), hp('p2', 'Lisa', false, 1), hp('p3', 'Ola', true, 0)]) },
    'GET /api/games/RYMD7K/me': { status: 401, body: { message: 'Inte inloggad' } },
  })
  renderAt('/h/RYMD7K', '/h/:code', <HostPage />)
  expect(await screen.findByText(/2 av 3 har tittat på sitt uppdrag/)).toBeInTheDocument()
  expect(screen.getByText(/2 gissningar/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Stäng gissningen nu/ })).toBeInTheDocument()
  expect(calls.every((c) => !c.path.includes('mission') && !c.path.includes('guess') && !c.path.includes('judging'))).toBe(true)
})

test('utan nyckel visas en förklaring', async () => {
  window.history.replaceState(null, '', '/h/RYMD7K')
  mockApi({})
  renderAt('/h/RYMD7K', '/h/:code', <HostPage />)
  expect(await screen.findByText(/Du behöver spelledarlänken/)).toBeInTheDocument()
})

test('lägger till ett eget uppdrag i lobbyn', async () => {
  hostKey.set('RYMD7K', 'k')
  const calls = mockApi({
    'GET /api/host/RYMD7K': { body: view('lobby', []) },
    'GET /api/games/RYMD7K/me': { status: 401, body: { message: 'Inte inloggad' } },
    'POST /api/host/RYMD7K/missions': { status: 201, body: { id: 'c1', text: 'Sjung en julsång', category: 'do', level: 'easy', custom: true, excluded: false } },
  })
  renderAt('/h/RYMD7K', '/h/:code', <HostPage />)
  fireEvent.change(await screen.findByLabelText('Lägg till ett eget uppdrag'), { target: { value: 'Sjung en julsång' } })
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /Lägg till/ }))
  })
  expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ text: 'Sjung en julsång', category: 'do', level: 'easy' })
})
