import { fireEvent, screen } from '@testing-library/react'
import { hostKey } from '../../api/client'
import { game, mockApi, player, renderAt } from '../start/kit/testing'
import JoinPage from './JoinPage'

beforeEach(() => localStorage.clear())

const me = { player: player('p1', 'Filippa'), gameCode: 'RYMD7K' }

test('går med med namn, figur och PIN och visar den personliga länken', async () => {
  const calls = mockApi({
    'GET /api/games/RYMD7K': { body: game('lobby', [player('p2', 'Kalle')]) },
    'GET /api/games/RYMD7K/me': { status: 401, body: { message: 'Inte inloggad' } },
    'POST /api/games/RYMD7K/players': { status: 201, body: { me, personalUrl: 'https://missions.tootit.se/p/RYMD7K#tok' } },
  })
  renderAt('/g/RYMD7K', '/g/:code', <JoinPage />)
  fireEvent.change(await screen.findByLabelText('Ditt namn'), { target: { value: 'Filippa' } })
  fireEvent.change(screen.getByLabelText('Siffra 1 av 4'), { target: { value: '12' } })
  fireEvent.click(screen.getByRole('button', { name: '🚀 Gå med' }))
  expect(screen.getByRole('alert')).toHaveTextContent('4 siffror')

  fireEvent.change(screen.getByLabelText('Siffra 1 av 4'), { target: { value: '1234' } })
  fireEvent.click(screen.getByRole('radio', { name: 'Grön' }))
  fireEvent.click(screen.getByRole('radio', { name: 'Tomteluva' }))
  fireEvent.click(screen.getByRole('radio', { name: '⭐' }))
  fireEvent.click(screen.getByRole('button', { name: '🚀 Gå med' }))

  expect(await screen.findByText('🎉 Du är med!')).toBeInTheDocument()
  const join = calls.find((c) => c.method === 'POST')!
  expect(join.body).toEqual({ name: 'Filippa', pin: '1234', avatar: { color: 'green', hat: 'santa', emoji: '⭐' } })
})

test('spelledaren skickar med sin nyckel när hen går med', async () => {
  hostKey.set('RYMD7K', 'nyckel')
  const calls = mockApi({
    'GET /api/games/RYMD7K': { body: game('lobby') },
    'GET /api/games/RYMD7K/me': { status: 401, body: { message: 'Inte inloggad' } },
    'POST /api/games/RYMD7K/players': { status: 201, body: { me, personalUrl: '/p/RYMD7K#tok' } },
  })
  renderAt('/g/RYMD7K', '/g/:code', <JoinPage />)
  fireEvent.change(await screen.findByLabelText('Ditt namn'), { target: { value: 'Mamma' } })
  fireEvent.change(screen.getByLabelText('Siffra 1 av 4'), { target: { value: '9876' } })
  fireEvent.click(screen.getByRole('button', { name: '🚀 Gå med' }))
  await screen.findByText('🎉 Du är med!')
  expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({ hostKey: 'nyckel' })
})

test('redan inloggad går direkt till startsidan', async () => {
  mockApi({
    'GET /api/games/RYMD7K': { body: game('active') },
    'GET /api/games/RYMD7K/me': { body: me },
  })
  renderAt('/g/RYMD7K', '/g/:code', <JoinPage />)
  expect(await screen.findByTestId('location')).toHaveTextContent('/spel/RYMD7K')
})

test('fullt spel visar bara inloggning', async () => {
  const many = Array.from({ length: 10 }, (_, i) => player(`p${i}`, `D${i}`))
  const calls = mockApi({
    'GET /api/games/RYMD7K': { body: game('active', many) },
    'GET /api/games/RYMD7K/me': { status: 401, body: { message: 'Inte inloggad' } },
    'POST /api/games/RYMD7K/login': { body: { me, personalUrl: '/p/RYMD7K#tok' } },
  })
  renderAt('/g/RYMD7K', '/g/:code', <JoinPage />)
  expect(await screen.findByText(/Spelet är fullt/)).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Ditt namn'), { target: { value: 'D1' } })
  fireEvent.change(screen.getByLabelText('Siffra 1 av 4'), { target: { value: '1111' } })
  fireEvent.click(screen.getByRole('button', { name: /Logga in/ }))
  expect(await screen.findByTestId('location')).toHaveTextContent('/spel/RYMD7K')
  expect(calls.find((c) => c.method === 'POST')!.path).toBe('/api/games/RYMD7K/login')
})

test('okänd kod visar ett fel', async () => {
  mockApi({})
  renderAt('/g/ABCDEF', '/g/:code', <JoinPage />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Hittar inget spel med koden ABCDEF')
})
