import { fireEvent, screen, waitFor } from '@testing-library/react'
import JudgePage from './JudgePage'
import { hostKey } from '../../api/client'
import { mockApi, player, renderAt } from '../reveal/common/testing'

const alva = player('00000000-0000-0000-0000-00000000000a', 'Alva', true)
const bo = player('00000000-0000-0000-0000-00000000000b', 'Bo')

const hostView = (phase: string) => ({
  game: {
    code: 'RYMD7K',
    name: 'Julveckan',
    startsAt: '2026-12-16T10:00:00Z',
    endsAt: '2026-12-23T10:00:00Z',
    phase,
    theme: 'space',
    difficulty: 'easy',
    players: [alva, bo],
    maxPlayers: 10,
  },
  players: [],
  excludedCount: 0,
  customMissionCount: 0,
})

const judging = () => [
  {
    target: alva,
    mission: { text: 'Säg "fantastiskt" tre gånger', category: 'say', level: 'easy' },
    guesses: [{ id: 1, guesser: bo, text: 'säger fantastiskt', createdAt: '2026-12-18T10:00:00Z', correct: null }],
  },
  {
    target: bo,
    mission: { text: 'Klappa händerna', category: 'do', level: 'easy' },
    guesses: [],
  },
]

beforeEach(() => hostKey.set('RYMD7K', 'nyckel123'))
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

test('bedömer en gissning i taget och startar avslöjandet', async () => {
  const calls = mockApi({
    'GET /api/host/RYMD7K': { body: hostView('judging') },
    'GET /api/host/RYMD7K/judging': { body: judging() },
    'PUT /api/host/RYMD7K/judging/1': { status: 204 },
    'POST /api/host/RYMD7K/reveal/start': { status: 204 },
  })
  renderAt('/h/RYMD7K/bedom', '/h/:code/bedom', <JudgePage />)

  expect(await screen.findByText('Säg "fantastiskt" tre gånger')).toBeInTheDocument()
  const next = screen.getByRole('button', { name: 'Nästa →' })
  expect(next).toBeDisabled()

  fireEvent.click(screen.getByRole('button', { name: /Rätt/ }))
  await waitFor(() => expect(next).toBeEnabled())
  const put = calls.find((c) => c.method === 'PUT')!
  expect(put.path).toBe('/api/host/RYMD7K/judging/1')
  expect(put.body).toEqual({ correct: true })

  fireEvent.click(next)
  expect(screen.getByText('Ingen gissade på Bo. 🤫')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Klar →' }))

  fireEvent.click(screen.getByRole('button', { name: /Börja avslöjandet/ }))
  expect(await screen.findByText('annan sida')).toBeInTheDocument()
  expect(calls.some((c) => c.method === 'POST' && c.path === '/api/host/RYMD7K/reveal/start')).toBe(true)
})

test('skickar spelledarnyckeln som Bearer', async () => {
  mockApi({
    'GET /api/host/RYMD7K': { body: hostView('judging') },
    'GET /api/host/RYMD7K/judging': { body: judging() },
  })
  renderAt('/h/RYMD7K/bedom', '/h/:code/bedom', <JudgePage />)
  await screen.findByText('Säg "fantastiskt" tre gånger')
  const init = vi.mocked(fetch).mock.calls[0][1] as RequestInit
  expect((init.headers as Record<string, string>).Authorization).toBe('Bearer nyckel123')
})

test('hämtar inga gissningar innan fasen är bedömning', async () => {
  const calls = mockApi({ 'GET /api/host/RYMD7K': { body: hostView('active') } })
  renderAt('/h/RYMD7K/bedom', '/h/:code/bedom', <JudgePage />)
  expect(await screen.findByText(/Gissningen är fortfarande öppen/)).toBeInTheDocument()
  expect(calls.some((c) => c.path.includes('/judging'))).toBe(false)
})

test('felaktig bedömning återställs och felet visas', async () => {
  mockApi({
    'GET /api/host/RYMD7K': { body: hostView('judging') },
    'GET /api/host/RYMD7K/judging': { body: judging() },
    'PUT /api/host/RYMD7K/judging/1': { status: 409, body: { message: 'Bedömningen är klar.' } },
  })
  renderAt('/h/RYMD7K/bedom', '/h/:code/bedom', <JudgePage />)
  fireEvent.click(await screen.findByRole('button', { name: /Fel/ }))
  expect(await screen.findByText('Bedömningen är klar.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Fel/ })).toHaveAttribute('aria-pressed', 'false')
})
