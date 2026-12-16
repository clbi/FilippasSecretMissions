import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, hostKey, type Schemas } from '../../api/client'
import { routes } from '../../App'
import { rememberGame } from '../start/kit/myGames'
import { fromLocalInput, toLocalInput } from '../start/kit/time'
import { Button, Card, ErrorText, Page, errorText } from '../start/kit/ui'

type Level = Schemas['Level']
type Theme = Schemas['Theme']

const levels: { id: Level; label: string; help: string }[] = [
  { id: 'easy', label: '🟢 Lätt', help: 'Passar barn' },
  { id: 'medium', label: '🟡 Medel', help: 'Lätta och medel' },
  { id: 'hard', label: '🔴 Svår', help: 'Medel och svåra' },
]
const themes: { id: Theme; label: string }[] = [
  { id: 'space', label: '🌌 Rymd' },
  { id: 'christmas', label: '🎄 Jul' },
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
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Card>
          <label className="g-field">
            Vad heter spelet?
            <input className="g-input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Julveckan hos mormor" />
          </label>
          <label className="g-field">
            Start
            <input className="g-input" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
          </label>
          <label className="g-field">
            Slut <small>Då stängs gissningen</small>
            <input className="g-input" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
          </label>
        </Card>

        <Card title="Hur svårt?">
          <div className="g-choices" role="group" aria-label="Svårighetsgrad">
            {levels.map((l) => (
              <button key={l.id} type="button" className="g-choice" aria-pressed={difficulty === l.id} onClick={() => setDifficulty(l.id)}>
                {l.label}
                <br />
                <small>{l.help}</small>
              </button>
            ))}
          </div>
        </Card>

        <Card title="Tema">
          <div className="g-choices" role="group" aria-label="Tema">
            {themes.map((t) => (
              <button key={t.id} type="button" className="g-choice" aria-pressed={theme === t.id} onClick={() => setTheme(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
        </Card>

        <Card>
          <label className="g-field">
            Mål (valfritt) <small>Hur många gånger ska man göra sitt uppdrag?</small>
            <input className="g-input" type="number" inputMode="numeric" min={1} max={100} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Till exempel 3" />
          </label>
        </Card>

        <ErrorText error={error} />
        <Button type="submit" disabled={busy}>
          {busy ? '🛰️ Skapar …' : '🚀 Skapa spelet'}
        </Button>
      </form>
    </Page>
  )
}
