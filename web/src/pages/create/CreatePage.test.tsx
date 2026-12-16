import { fireEvent, screen } from '@testing-library/react'
import { hostKey } from '../../api/client'
import { mockApi, renderAt } from '../start/kit/testing'
import CreatePage from './CreatePage'

beforeEach(() => localStorage.clear())

test('skapar ett spel, sparar spelledarnyckeln och går till spelledarvyn', async () => {
  const calls = mockApi({
    'POST /api/games': {
      status: 201,
      body: { code: 'RYMD7K', hostKey: 'hemlig', joinUrl: 'https://missions.tootit.se/g/RYMD7K', hostUrl: 'https://missions.tootit.se/h/RYMD7K#hemlig' },
    },
  })
  renderAt('/ny', '/ny', <CreatePage />)
  fireEvent.click(screen.getByRole('button', { name: /Skapa spelet/ }))
  expect(screen.getByRole('alert')).toHaveTextContent('namn')

  fireEvent.change(screen.getByLabelText('Vad heter spelet?'), { target: { value: 'Julveckan' } })
  fireEvent.click(screen.getByRole('button', { name: /🟡 Medel/ }))
  fireEvent.click(screen.getByRole('button', { name: /Skapa spelet/ }))

  expect(await screen.findByTestId('location')).toHaveTextContent('/h/RYMD7K')
  expect(hostKey.get('RYMD7K')).toBe('hemlig')
  const body = calls[0].body as Record<string, unknown>
  expect(body).toMatchObject({ name: 'Julveckan', difficulty: 'medium', goalCount: null })
  expect(new Date(body.endsAt as string).getTime()).toBeGreaterThan(new Date(body.startsAt as string).getTime())
})
