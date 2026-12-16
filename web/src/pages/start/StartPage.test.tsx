import { fireEvent, screen } from "@testing-library/react"
import { renderAt } from "./kit/testing"
import StartPage from "./StartPage"

test('ogiltig kod ger ett fel, giltig kod går till gå med-sidan', async () => {
  renderAt('/', '/', <StartPage />)
  fireEvent.change(screen.getByLabelText('Spelkod'), { target: { value: 'ab' } })
  fireEvent.click(screen.getByRole('button', { name: /Gå med/ }))
  expect(screen.getByRole('alert')).toHaveTextContent('6 tecken')

  fireEvent.change(screen.getByLabelText('Spelkod'), { target: { value: 'rymd7k' } })
  fireEvent.click(screen.getByRole('button', { name: /Gå med/ }))
  expect(await screen.findByTestId('location')).toHaveTextContent('/g/RYMD7K')
})
