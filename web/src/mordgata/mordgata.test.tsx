import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { threads } from './content/messages'
import { contacts, calls } from './content/phone'
import { places, shared, timeline } from './content/places'
import { suspects } from './content/suspects'
import { SkullButton } from './SkullButton'

test('dödskallen syns i hörnet men inte inne i mordgåtan', () => {
  const { unmount } = render(
    <MemoryRouter initialEntries={['/']}>
      <SkullButton />
    </MemoryRouter>,
  )
  expect(screen.getByRole('link', { name: 'Mordgåtan' })).toHaveAttribute('href', '/mordgata')
  unmount()
  render(
    <MemoryRouter initialEntries={['/mordgata']}>
      <SkullButton />
    </MemoryRouter>,
  )
  expect(screen.queryByRole('link', { name: 'Mordgåtan' })).toBeNull()
})

test('20 misstänkta med samma id:n som servern', () => {
  // Samma lista som internal/mordgata/case.go.
  expect(suspects.map((s) => s.id)).toEqual([
    'katarina', 'oskar', 'ebba', 'maria', 'sofia', 'rasmus', 'fredrik', 'anders', 'peter', 'goran',
    'lena', 'tomas', 'viktor', 'pernilla', 'hanna', 'jonas', 'elin', 'bengt', 'ida', 'mikael',
  ])
})

test('innehållet hänger ihop', () => {
  const placeIds = new Set(places.map((p) => p.id))
  for (const v of [...timeline, ...shared.flatMap((p) => p.visits)]) expect(placeIds).toContain(v.place)
  const names = new Set(contacts.map((c) => c.name))
  for (const c of calls) expect(names).toContain(c.who)
  for (const t of threads) expect(t.messages.length).toBeGreaterThan(0)
})

test('mördaren och lösningen står inte i frontenden', async () => {
  const files = import.meta.glob('./**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true })
  for (const [path, src] of Object.entries(files)) {
    if (path.includes('.test.')) continue
    expect(src as string, path).not.toMatch(/båtshake och|är mördaren|culprit/i)
  }
})

test('lösningstiden skrivs läsbart', async () => {
  const { duration } = await import('./format')
  expect(duration(9)).toBe('9 s')
  expect(duration(249)).toBe('4 min 9 s')
  expect(duration(3 * 3600 + 12 * 60)).toBe('3 tim 12 min')
  expect(duration(2 * 86400 + 3 * 3600 + 59)).toBe('2 d 3 tim')
})
