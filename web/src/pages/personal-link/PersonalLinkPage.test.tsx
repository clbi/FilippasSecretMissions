import { screen } from '@testing-library/react'
import { game, mockApi, player, renderAt } from '../start/kit/testing'
import PersonalLinkPage from './PersonalLinkPage'

test('byter token från länken mot inloggning och går till startsidan', async () => {
  window.history.replaceState(null, '', '/p/RYMD7K#hemligtoken')
  const calls = mockApi({
    'POST /api/games/RYMD7K/session': { body: { me: { player: player('p1', 'Filippa'), gameCode: 'RYMD7K' }, personalUrl: '' } },
    'GET /api/games/RYMD7K': { body: game('active') },
  })
  renderAt('/p/RYMD7K', '/p/:code', <PersonalLinkPage />)
  expect(await screen.findByTestId('location')).toHaveTextContent('/spel/RYMD7K')
  expect(calls[0].body).toEqual({ token: 'hemligtoken' })
  expect(window.location.hash).toBe('')
})

test('fel token visar inloggning med PIN', async () => {
  window.history.replaceState(null, '', '/p/RYMD7K#fel')
  mockApi({ 'POST /api/games/RYMD7K/session': { status: 401, body: { message: 'Länken fungerar inte längre.' } } })
  renderAt('/p/RYMD7K', '/p/:code', <PersonalLinkPage />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Länken fungerar inte längre.')
})
