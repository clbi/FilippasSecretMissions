import { render, screen } from '@testing-library/react'
import App from './App'

test('startsidan renderas', async () => {
  render(<App />)
  expect(await screen.findByRole('heading', { name: 'Filippas Secret Missions' })).toBeInTheDocument()
})
