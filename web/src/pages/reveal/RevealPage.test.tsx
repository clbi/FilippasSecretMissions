import { act, fireEvent, screen, within } from '@testing-library/react'
import RevealPage from './RevealPage'
import { hostKey } from '../../api/client'
import { revealTiming, sortScores, type Score } from './common/shared'
import { mockApi, player, renderAt } from './common/testing'

const alva = player('00000000-0000-0000-0000-00000000000a', 'Alva')
const bo = player('00000000-0000-0000-0000-00000000000b', 'Bo')
const cleo = player('00000000-0000-0000-0000-00000000000c', 'Cleo')

const alvaEntry = {
  player: alva,
  mission: { text: 'Nynna en julsång vid maten', category: 'do', level: 'easy' },
  logs: [{ id: 1, note: 'Vid frukosten', doneAt: '2026-12-17T08:00:00Z' }],
  guesses: [
    { id: 2, guesser: cleo, text: 'sjunger', createdAt: '2026-12-18T10:00:00Z', correct: true },
    { id: 1, guesser: bo, text: 'nynnar julsånger', createdAt: '2026-12-17T10:00:00Z', correct: true },
  ],
}
const boEntry = {
  player: bo,
  mission: { text: 'Säg "kosmiskt"', category: 'say', level: 'easy' },
  logs: [],
  guesses: [{ id: 3, guesser: alva, text: 'dansar', createdAt: '2026-12-18T10:00:00Z', correct: false }],
}

const score = (p: typeof alva, points: number, firstCorrectAt: string | null): Score => ({
  player: p,
  points,
  guessPoints: points,
  correctGuesses: points > 0 ? 1 : 0,
  firstInGameBonus: false,
  sneakBonus: false,
  firstCorrectAt,
})

beforeAll(() => {
  revealTiming.drumMs = 0
  revealTiming.confettiMs = 0
})
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

test('väntar om avslöjandet inte har börjat', async () => {
  mockApi({
    'GET /api/games/RYMD7K/reveal': { status: 409, body: { message: 'Inte än.' } },
    'GET /api/games/RYMD7K': {
      body: { code: 'RYMD7K', name: 'x', startsAt: '', endsAt: '', phase: 'judging', theme: 'space', difficulty: 'easy', players: [], maxPlayers: 10 },
    },
  })
  renderAt('/spel/RYMD7K/avslojande', '/spel/:code/avslojande', <RevealPage />)
  expect(await screen.findByText('Avslöjandet har inte börjat än')).toBeInTheDocument()
})

test('fastnar inte på väntläget om avslöjandet börjar mellan anropen', async () => {
  let calls = 0
  mockApi({
    // Första hämtningen sker precis innan spelledaren startar avslöjandet.
    'GET /api/games/RYMD7K/reveal': () =>
      ++calls === 1
        ? { status: 409, body: { message: 'Inte än.' } }
        : { body: { phase: 'reveal', revealIndex: 0, total: 2, entries: [] } },
    'GET /api/games/RYMD7K': {
      body: { code: 'RYMD7K', name: 'x', startsAt: '', endsAt: '', phase: 'reveal', theme: 'space', difficulty: 'easy', players: [], maxPlayers: 10 },
    },
  })
  renderAt('/spel/RYMD7K/avslojande', '/spel/:code/avslojande', <RevealPage />)
  expect(await screen.findByText('2 hemliga uppdrag ska avslöjas')).toBeInTheDocument()
  expect(screen.queryByText('Avslöjandet har inte börjat än')).not.toBeInTheDocument()
})

test('visar uppdrag, gissningar i tidsordning med poäng, och loggen', async () => {
  mockApi({
    'GET /api/games/RYMD7K/reveal': { body: { phase: 'reveal', revealIndex: 1, total: 2, entries: [alvaEntry] } },
  })
  renderAt('/spel/RYMD7K/avslojande', '/spel/:code/avslojande', <RevealPage />)

  const card = await screen.findByRole('article', { name: 'Alvas uppdrag' })
  expect(card).toHaveTextContent('Nynna en julsång vid maten')
  expect(card).toHaveTextContent('2 av 2 gissade rätt')
  const text = card.textContent!
  expect(text.indexOf('Bo')).toBeLessThan(text.indexOf('Cleo'))
  expect(card).toHaveTextContent('🥇Först rätt +3')
  expect(card).toHaveTextContent('🥈Tvåa +2')
  expect(card).toHaveTextContent('Vid frukosten')
  expect(card).toHaveTextContent('Gjorde det 1 gång!')
  // Ingen spelledarnyckel: ingen knapp
  expect(screen.queryByRole('button', { name: /Visa nästa/ })).toBeNull()
})

test('spelledaren visar nästa: trumvirvel och sedan nytt kort', async () => {
  hostKey.set('RYMD7K', 'nyckel')
  let index = 1
  const calls = mockApi({
    'GET /api/games/RYMD7K/reveal': () => ({
      body: { phase: 'reveal', revealIndex: index, total: 2, entries: [alvaEntry, boEntry].slice(0, index) },
    }),
    'POST /api/host/RYMD7K/reveal/next': () => {
      index++
      return { body: { index, phase: 'reveal' } }
    },
  })
  renderAt('/spel/RYMD7K/avslojande', '/spel/:code/avslojande', <RevealPage />)
  fireEvent.click(await screen.findByRole('button', { name: /Visa nästa/ }))
  expect(await screen.findByRole('article', { name: 'Bos uppdrag' })).toHaveTextContent('smygbonus +3')
  expect(calls.find((c) => c.method === 'POST')?.path).toBe('/api/host/RYMD7K/reveal/next')
  expect(await screen.findByRole('button', { name: /Visa topplistan/ })).toBeInTheDocument()
})

test('topplistan sorteras på poäng och sedan tidigaste rätta gissning', async () => {
  mockApi({
    'GET /api/games/RYMD7K/reveal': {
      body: {
        phase: 'finished',
        revealIndex: 2,
        total: 2,
        entries: [alvaEntry, boEntry],
        scores: [
          score(alva, 3, '2026-12-18T10:00:00Z'),
          score(bo, 5, '2026-12-19T10:00:00Z'),
          score(cleo, 5, '2026-12-17T10:00:00Z'),
        ],
      },
    },
  })
  renderAt('/spel/RYMD7K/avslojande', '/spel/:code/avslojande', <RevealPage />)
  expect(await screen.findByRole('heading', { name: '🏆 Cleo vinner!' })).toBeInTheDocument()
  const rows = within(screen.getByRole('list', { name: 'Topplista' })).getAllByRole('listitem')
  expect(rows.map((r) => r.textContent?.match(/(Alva|Bo|Cleo)/)?.[1])).toEqual(['Cleo', 'Bo', 'Alva'])

  await act(async () => fireEvent.click(screen.getByRole('button', { name: /Se allas uppdrag/ })))
  expect(screen.getByRole('article', { name: 'Bos uppdrag' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /Alva/ }))
  expect(screen.getByRole('article', { name: 'Alvas uppdrag' })).toBeInTheDocument()
})

test('sortScores: den utan rätt gissning hamnar sist vid lika poäng', () => {
  const s = sortScores([score(alva, 3, null), score(bo, 3, '2026-12-20T00:00:00Z')])
  expect(s.map((x) => x.player.name)).toEqual(['Bo', 'Alva'])
})
