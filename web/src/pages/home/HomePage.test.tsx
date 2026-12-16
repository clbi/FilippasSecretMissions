import { act, fireEvent, screen } from '@testing-library/react'
import { game, mockApi, player, renderAt } from '../start/kit/testing'
import HomePage from './HomePage'

beforeEach(() => localStorage.clear())

const me = { player: player('p1', 'Filippa'), gameCode: 'RYMD7K' }
const stats = { phase: 'active', totalLogs: 7, playerCount: 3, endsAt: '2099-01-01T00:00:00Z', serverTime: new Date().toISOString(), myLogs: 1, goalCount: 3 }

function activeGame(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/games/RYMD7K/me': { body: me },
    'GET /api/games/RYMD7K': { body: game('active', [me.player, player('p2', 'Kalle'), player('p3', 'Lisa')]) },
    'GET /api/games/RYMD7K/stats': { body: stats },
    'GET /api/games/RYMD7K/me/logs': { body: [{ id: 1, note: 'Vid frukosten', doneAt: '2026-12-16T08:00:00Z' }] },
    'GET /api/games/RYMD7K/me/mission': { body: { text: 'Säg ordet banan tre gånger', category: 'say', level: 'easy' } },
    'POST /api/games/RYMD7K/me/mission/seen': { status: 204 },
    'POST /api/games/RYMD7K/me/logs': { status: 201, body: { id: 2, note: '', doneAt: '2026-12-16T09:00:00Z' } },
    ...extra,
  })
}

test('uppdraget hämtas och visas först efter tryck, och döljs igen', async () => {
  const calls = activeGame()
  renderAt('/spel/RYMD7K', '/spel/:code', <HomePage />)
  expect(await screen.findByText('Hej Filippa!')).toBeInTheDocument()
  expect(screen.queryByText(/banan/)).not.toBeInTheDocument()
  expect(calls.some((c) => c.path.endsWith('/me/mission'))).toBe(false)

  fireEvent.click(screen.getByRole('button', { name: /Tryck för att visa/ }))
  expect(await screen.findByText('Säg ordet banan tre gånger')).toBeInTheDocument()
  expect(calls.some((c) => c.method === 'POST' && c.path.endsWith('/me/mission/seen'))).toBe(true)

  fireEvent.click(screen.getByRole('button', { name: /dölja/ }))
  expect(screen.queryByText(/banan/)).not.toBeInTheDocument()
})

test('visar nedräkning, gruppens total, målet och loggar ett utförande', async () => {
  const calls = activeGame()
  renderAt('/spel/RYMD7K', '/spel/:code', <HomePage />)
  expect(await screen.findByRole('timer')).toBeInTheDocument()
  expect(screen.getByText('7')).toBeInTheDocument()
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1')
  expect(screen.getByText('Vid frukosten')).toBeInTheDocument()

  fireEvent.change(screen.getByLabelText(/Anteckning/), { target: { value: ' Vid middagen ' } })
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /Jag gjorde det!/ }))
  })
  const post = calls.find((c) => c.method === 'POST' && c.path.endsWith('/me/logs'))
  expect(post?.body).toEqual({ note: 'Vid middagen' })
})

test('i lobbyn hämtas varken uppdrag eller logg', async () => {
  const calls = mockApi({
    'GET /api/games/RYMD7K/me': { body: me },
    'GET /api/games/RYMD7K': { body: game('lobby', [me.player]) },
    'GET /api/games/RYMD7K/stats': { body: { ...stats, phase: 'lobby' } },
  })
  renderAt('/spel/RYMD7K', '/spel/:code', <HomePage />)
  expect(await screen.findByText(/minst 3 behövs/)).toBeInTheDocument()
  expect(calls.some((c) => c.path.includes('/me/mission') || c.path.includes('/me/logs'))).toBe(false)
})

test('inte inloggad skickas till gå med-sidan', async () => {
  mockApi({ 'GET /api/games/RYMD7K/me': { status: 401, body: { message: 'Inte inloggad' } } })
  renderAt('/spel/RYMD7K', '/spel/:code', <HomePage />)
  expect(await screen.findByTestId('location')).toHaveTextContent('/g/RYMD7K')
})
