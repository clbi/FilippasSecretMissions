import { fireEvent, screen, waitFor } from '@testing-library/react'
import GuessPage from './GuessPage'
import { mockApi, player, renderAt } from '../reveal/common/testing'

const alva = player('00000000-0000-0000-0000-00000000000a', 'Alva')
const bo = player('00000000-0000-0000-0000-00000000000b', 'Bo')
const cleo = player('00000000-0000-0000-0000-00000000000c', 'Cleo')

const game = (phase: string) => ({
  code: 'RYMD7K',
  name: 'Julveckan',
  startsAt: '2026-12-16T10:00:00Z',
  endsAt: '2026-12-23T10:00:00Z',
  phase,
  theme: 'space',
  difficulty: 'easy',
  players: [alva, bo, cleo],
  maxPlayers: 10,
})

afterEach(() => vi.unstubAllGlobals())

test('visar alla utom mig själv, och en inlämnad gissning är låst', async () => {
  mockApi({
    'GET /api/games/RYMD7K': { body: game('active') },
    'GET /api/games/RYMD7K/me': { body: { player: alva, gameCode: 'RYMD7K' } },
    'GET /api/games/RYMD7K/me/guesses': {
      body: [{ targetId: bo.id, text: 'säga banan', createdAt: '2026-12-17T12:00:00Z' }],
    },
  })
  renderAt('/spel/RYMD7K/gissa', '/spel/:code/gissa', <GuessPage />)

  const boCard = await screen.findByRole('region', { name: 'Bo' })
  expect(boCard).toHaveTextContent('Gissning inlämnad')
  expect(boCard).toHaveTextContent('säga banan')
  expect(boCard.querySelector('textarea')).toBeNull()
  expect(screen.getByRole('region', { name: 'Cleo' }).querySelector('textarea')).not.toBeNull()
  expect(screen.queryByRole('region', { name: 'Alva' })).toBeNull()
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1')
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '2')
})

test('skickar en gissning först efter bekräftelse och låser den', async () => {
  const calls = mockApi({
    'GET /api/games/RYMD7K': { body: game('active') },
    'GET /api/games/RYMD7K/me': { body: { player: alva, gameCode: 'RYMD7K' } },
    'GET /api/games/RYMD7K/me/guesses': { body: [] },
    'POST /api/games/RYMD7K/me/guesses': (b) => ({
      status: 201,
      body: { ...(b as object), createdAt: '2026-12-18T09:00:00Z' },
    }),
  })
  renderAt('/spel/RYMD7K/gissa', '/spel/:code/gissa', <GuessPage />)

  fireEvent.change(await screen.findByLabelText('Jag tror att Cleo ska…'), {
    target: { value: '  hoppa på ett ben ' },
  })
  const cleoCard = screen.getByRole('region', { name: 'Cleo' })
  fireEvent.click(cleoCard.querySelector('button')!)
  expect(calls.some((c) => c.method === 'POST')).toBe(false)

  fireEvent.click(screen.getByRole('button', { name: /Lås gissningen/ }))
  await waitFor(() => expect(cleoCard).toHaveTextContent('Gissning inlämnad'))
  expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
    targetId: cleo.id,
    text: 'hoppa på ett ben',
  })
})

test('visar serverns fel om gissningen inte går att lämna in', async () => {
  mockApi({
    'GET /api/games/RYMD7K': { body: game('active') },
    'GET /api/games/RYMD7K/me': { body: { player: alva, gameCode: 'RYMD7K' } },
    'GET /api/games/RYMD7K/me/guesses': { body: [] },
    'POST /api/games/RYMD7K/me/guesses': { status: 409, body: { message: 'Gissningen är stängd.' } },
  })
  renderAt('/spel/RYMD7K/gissa', '/spel/:code/gissa', <GuessPage />)
  fireEvent.change(await screen.findByLabelText('Jag tror att Bo ska…'), { target: { value: 'sjunga' } })
  fireEvent.click(screen.getByRole('region', { name: 'Bo' }).querySelector('button')!)
  fireEvent.click(screen.getByRole('button', { name: /Lås gissningen/ }))
  expect(await screen.findByText('Gissningen är stängd.')).toBeInTheDocument()
})

test('ingen textruta när gissningen är stängd', async () => {
  mockApi({
    'GET /api/games/RYMD7K': { body: game('judging') },
    'GET /api/games/RYMD7K/me': { body: { player: alva, gameCode: 'RYMD7K' } },
    'GET /api/games/RYMD7K/me/guesses': { body: [] },
  })
  renderAt('/spel/RYMD7K/gissa', '/spel/:code/gissa', <GuessPage />)
  expect(await screen.findByText(/Gissningen är stängd/)).toBeInTheDocument()
  expect(document.querySelector('textarea')).toBeNull()
})

test('inte inloggad: länk till att gå med', async () => {
  mockApi({
    'GET /api/games/RYMD7K': { body: game('active') },
    'GET /api/games/RYMD7K/me': { status: 401, body: { message: 'Du är inte med i spelet.' } },
    'GET /api/games/RYMD7K/me/guesses': { status: 401, body: { message: 'Du är inte med i spelet.' } },
  })
  renderAt('/spel/RYMD7K/gissa', '/spel/:code/gissa', <GuessPage />)
  expect(await screen.findByRole('link', { name: /Gå med/ })).toHaveAttribute('href', '/g/RYMD7K')
})
