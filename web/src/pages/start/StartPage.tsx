import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { routes } from '../../App'
import { CODE_RE, normalizeCode } from './kit/code'
import { listMyGames } from './kit/myGames'
import { Button, Card, ErrorText, LinkButton, Page } from './kit/ui'

export default function StartPage() {
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const myGames = listMyGames()

  function join(e: FormEvent) {
    e.preventDefault()
    if (!CODE_RE.test(code)) {
      setError('Spelkoden är 6 tecken, till exempel RYMD7K.')
      return
    }
    navigate(routes.join(code))
  }

  return (
    <Page>
      <h1>Filippas Secret Missions</h1>
      <p className="g-lead">🕵️ Hemliga uppdrag. Klara ditt eget och gissa vad de andra har!</p>

      <Card title="🚀 Gå med i ett spel">
        <form onSubmit={join} className="g-card" style={{ padding: 0, border: 0, background: 'none' }}>
          <label className="g-field">
            Spelkod
            <input
              className="g-input g-code-input"
              value={code}
              onChange={(e) => {
                setCode(normalizeCode(e.target.value))
                setError(null)
              }}
              placeholder="RYMD7K"
              autoCapitalize="characters"
              autoComplete="off"
              inputMode="text"
              aria-label="Spelkod"
            />
          </label>
          <ErrorText error={error} />
          <Button type="submit">Gå med ➡️</Button>
        </form>
      </Card>

      <Card title="🛸 Ny uppdragskontroll">
        <p className="g-muted">Skapa ett spel och bjud in 3–10 deltagare.</p>
        <LinkButton to={routes.create()} variant="secondary">
          ✨ Skapa spel
        </LinkButton>
      </Card>

      {myGames.length > 0 && (
        <Card title="📒 Mina spel">
          <ul className="g-list">
            {myGames.map((g) => (
              <li key={g.code}>
                <span>
                  <Link to={routes.home(g.code)}>{g.name}</Link> <small>({g.code})</small>
                </span>
                {g.host && (
                  <Link to={routes.host(g.code)} aria-label={`Styr ${g.name}`}>
                    🎛️ Styr
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Page>
  )
}
