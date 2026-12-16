import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, hostKey, type Schemas } from '../../api/client'
import { routes } from '../../App'
import { rememberGame } from '../start/kit/myGames'
import { fromLocalInput, toLocalInput } from '../start/kit/time'
import { ChoiceGroup, TextField, useTheme } from '../../components'
import { Button, Card, ErrorText, Page, errorText } from '../start/kit/ui'

type Level = Schemas['Level']
type Theme = Schemas['Theme']

const levels: { value: Level; label: string; icon: string }[] = [
  { value: 'easy', label: 'Lätt (passar barn)', icon: '🟢' },
  { value: 'medium', label: 'Medel', icon: '🟡' },
  { value: 'hard', label: 'Svår', icon: '🔴' },
]
const themes: { value: Theme; label: string; icon: string }[] = [
  { value: 'space', label: 'Rymd', icon: '🌌' },
  { value: 'christmas', label: 'Jul', icon: '🎄' },
]

export default function CreatePage() {
  const navigate = useNavigate()
  const now = new Date()
  const [name, setName] = useState('')
  const [startsAt, setStartsAt] = useState(toLocalInput(now))
  const [endsAt, setEndsAt] = useState(toLocalInput(new Date(now.getTime() + 7 * 86400_000)))
  const [difficulty, setDifficulty] = useState<Level>('easy')
  const [theme, setTheme] = useState<Theme>(now.getMonth() === 11 ? 'christmas' : 'space')
  const [goal, setGoal] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useTheme(theme)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!name.trim()) return setError('Ge spelet ett namn.')
    if (new Date(endsAt) <= new Date(startsAt)) return setError('Slutet måste vara efter starten.')
    const goalCount = goal ? Number(goal) : null
    if (goalCount !== null && (!Number.isInteger(goalCount) || goalCount < 1 || goalCount > 100))
      return setError('Målet ska vara ett tal mellan 1 och 100.')
    setBusy(true)
    try {
      const body: Schemas['CreateGameRequest'] = {
        name: name.trim(),
        startsAt: fromLocalInput(startsAt),
        endsAt: fromLocalInput(endsAt),
        difficulty,
        theme,
        goalCount,
      }
      const res = await api<Schemas['CreateGameResponse']>('/api/games', { body })
      hostKey.set(res.code, res.hostKey)
      rememberGame({ code: res.code, name: body.name, host: true })
      navigate(routes.host(res.code), { state: { justCreated: true } })
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <Page>
      <h1>✨ Skapa spel</h1>
      <form onSubmit={submit} className="g-form">
        <Card>
          <TextField label="Vad heter spelet?" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Julveckan hos mormor" />
          <TextField label="Start" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
          <TextField label="Slut" hint="Då stängs gissningen" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
        </Card>

        <Card>
          <ChoiceGroup label="Hur svårt?" options={levels} value={difficulty} onChange={setDifficulty} />
          <ChoiceGroup label="Tema" options={themes} value={theme} onChange={setTheme} />
        </Card>

        <Card>
          <TextField
            label="Mål (valfritt)"
            hint="Hur många gånger ska man göra sitt uppdrag?"
            type="number"
            inputMode="numeric"
            min={1}
            max={100}
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="Till exempel 3"
          />
        </Card>

        <ErrorText error={error} />
        <Button type="submit" disabled={busy}>
          {busy ? '🛰️ Skapar …' : '🚀 Skapa spelet'}
        </Button>
      </form>
    </Page>
  )
}
