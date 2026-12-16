import { act, fireEvent, render, screen } from '@testing-library/react'
import { Avatar } from './Avatar'
import { Countdown, timeLeft } from './Countdown'
import DemoPage from './DemoPage'
import { PinInput } from './Form'
import { TapToReveal } from './TapToReveal'

afterEach(() => {
  vi.useRealTimers()
})

test('Tryck för att visa: hemligheten finns inte i DOM förrän man trycker', () => {
  vi.useFakeTimers()
  render(<TapToReveal hideAfterMs={5000}>Hemligt uppdrag</TapToReveal>)
  expect(screen.queryByText('Hemligt uppdrag')).not.toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: /Tryck för att visa/ }))
  expect(screen.getByText('Hemligt uppdrag')).toBeInTheDocument()

  act(() => {
    vi.advanceTimersByTime(5000)
  })
  expect(screen.queryByText('Hemligt uppdrag')).not.toBeInTheDocument()
})

test('Tryck för att visa: döljs vid nytt tryck och anropar onReveal', () => {
  const onReveal = vi.fn()
  render(<TapToReveal onReveal={onReveal}>Hemligt</TapToReveal>)
  const btn = screen.getByRole('button')
  fireEvent.click(btn)
  expect(onReveal).toHaveBeenCalledTimes(1)
  fireEvent.click(btn)
  expect(screen.queryByText('Hemligt')).not.toBeInTheDocument()
})

test('timeLeft räknar dagar, timmar, minuter och sekunder', () => {
  const now = new Date('2026-12-16T12:00:00Z')
  const to = new Date('2026-12-18T15:04:05Z')
  expect(timeLeft(to, now)).toMatchObject({ days: 2, hours: 3, minutes: 4, seconds: 5 })
  expect(timeLeft(now, to).total).toBe(0)
})

test('Countdown visar slottext när tiden passerat', () => {
  render(<Countdown to="2000-01-01T00:00:00Z" doneText="Krismöte!" />)
  expect(screen.getByText('Krismöte!')).toBeInTheDocument()
})

test('Avatar har namn för skärmläsare', () => {
  render(<Avatar avatar={{ color: 'red', hat: 'santa', emoji: '🎄' }} name="Filippa" />)
  expect(screen.getByRole('img', { name: 'Filippa (figur)' })).toBeInTheDocument()
})

test('PinInput tar bara siffror och klarar inklistring', () => {
  const onChange = vi.fn()
  render(<PinInput value="" onChange={onChange} />)
  fireEvent.change(screen.getByLabelText('Siffra 1 av 4'), { target: { value: '12a34' } })
  expect(onChange).toHaveBeenLastCalledWith('1234')
})

test('demosidan renderas i båda temana', () => {
  render(<DemoPage />)
  expect(screen.getByRole('heading', { name: 'Designdemo' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('radio', { name: /Jul/ }))
  expect(document.documentElement.dataset.theme).toBe('christmas')
  expect(screen.getByRole('radio', { name: /Tomteluva/ })).toBeInTheDocument()
})
