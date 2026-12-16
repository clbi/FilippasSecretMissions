import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import MasterPage from './MasterPage'

const dashboard = {
  generatedAt: '2026-12-20T18:00:00Z',
  totals: {
    games: 12,
    gamesByPhase: { lobby: 2, active: 3, judging: 1, reveal: 0, finished: 6 },
    gamesLast7Days: 4,
    players: 60,
    playersLast7Days: 20,
    avgPlayersPerGame: 5,
    assignments: 55,
    assignmentsSeen: 50,
    bankMissions: 1200,
    customMissions: 3,
    excludedMissions: 7,
    missionLogs: 80,
    guesses: 90,
    guessesJudged: 40,
    guessesCorrect: 10,
  },
  activity: [{ day: '2026-12-20', games: 2, players: 9, guesses: 4, mysteryGuesses: 1 }],
  gamesByDifficulty: [{ key: 'easy', count: 12 }],
  gamesByTheme: [{ key: 'space', count: 12 }],
  gameSizes: [{ players: 5, games: 12 }],
  assignmentsByCategory: [{ level: 'easy', category: 'say', count: 55 }],
  recentGames: [
    {
      name: 'Julafton hos mormor',
      phase: 'active',
      difficulty: 'easy',
      theme: 'christmas',
      createdAt: '2026-12-20T10:00:00Z',
      startsAt: '2026-12-20T10:00:00Z',
      endsAt: '2026-12-24T10:00:00Z',
      phaseChangedAt: '2026-12-20T10:00:00Z',
      players: 6,
      missionsSeen: 6,
      logs: 3,
      guesses: 2,
      guessesCorrect: 0,
    },
  ],
  topMissions: [],
  mystery: {
    players: 8,
    investigators: 7,
    guesses: 20,
    solved: 3,
    onLeaderboard: 2,
    avgGuessesToSolve: 4.5,
    suspects: [{ key: 'maria', count: 5 }],
    leaderboard: [{ rank: 1, name: 'Detektiven', guesses: 2, solvedAt: '2026-12-19T20:00:00Z', solveSeconds: 5400 }],
    totalActiveSeconds: 7200,
    avgActiveSeconds: 900,
    avgSolveSeconds: 5400,
    medianSolveSeconds: 5400,
    fastestSolveSeconds: 3000,
    countries: [
      { key: 'SE', count: 7 },
      { key: '', count: 1 },
    ],
    cities: [{ key: 'Göteborg, SE', count: 4 }],
    visitRetentionDays: 90,
    recentPlayers: [
      {
        startedAt: '2026-12-19T18:00:00Z',
        lastSeen: '2026-12-19T19:30:00Z',
        activeSeconds: 1500,
        requests: 30,
        guesses: 2,
        solved: true,
        solveSeconds: 5400,
        scoreName: 'Detektiven',
        ips: ['198.51.100.7'],
        places: ['Göteborg, Västra Götaland, SE'],
      },
    ],
  },
}

function json(status: number, body: unknown) {
  return Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  )
}

afterEach(() => vi.restoreAllMocks())

describe('MasterPage', () => {
  it('visar inloggning och sedan dashboarden', async () => {
    let loggedIn = false
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input)
      if (url === '/api/master/me')
        return loggedIn ? json(200, { email: 'a@b.se' }) : json(401, { message: 'Logga in först.' })
      if (url === '/api/master/login') {
        const body = JSON.parse(String(init?.body))
        if (body.password !== 'rätt') return json(401, { message: 'Fel e-post eller lösenord.' })
        loggedIn = true
        return json(200, { email: body.email, expiresAt: '2026-12-21T06:00:00Z' })
      }
      if (url === '/api/master/dashboard') return json(200, dashboard)
      return json(404, { message: 'Finns inte.' })
    })

    render(<MasterPage />)
    const email = await screen.findByLabelText('E-post')
    fireEvent.change(email, { target: { value: 'claes@tootit.se' } })
    fireEvent.change(screen.getByLabelText('Lösenord'), { target: { value: 'fel' } })
    fireEvent.click(screen.getByRole('button', { name: 'Logga in' }))
    expect(await screen.findByText('Fel e-post eller lösenord.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Lösenord'), { target: { value: 'rätt' } })
    fireEvent.click(screen.getByRole('button', { name: 'Logga in' }))

    expect(await screen.findByText('Spel skapade')).toBeInTheDocument()
    expect(screen.getByText('Julafton hos mormor')).toBeInTheDocument()
    expect(screen.getByText('Maria Sundberg')).toBeInTheDocument()
    expect(screen.getByText('1. Detektiven')).toBeInTheDocument()
    expect(screen.getByText('198.51.100.7')).toBeInTheDocument()
    expect(screen.getByText('Göteborg, Västra Götaland, Sverige')).toBeInTheDocument()
    expect(screen.getByText('Sverige')).toBeInTheDocument()
    expect(screen.getByText('Okänt')).toBeInTheDocument()
    expect(screen.getByText('25 min 0 s')).toBeInTheDocument()
    // Igång = aktiva + bedömning + avslöjande.
    await waitFor(() => expect(screen.getByText('Spel igång').previousSibling).toHaveTextContent('4'))
    expect(fetchMock).toHaveBeenCalledWith('/api/master/dashboard', expect.anything())
  })
})
