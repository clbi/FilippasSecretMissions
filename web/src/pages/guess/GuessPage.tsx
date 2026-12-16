// Krismötet: gissa vilket uppdrag de andra har. En låst fritextgissning per deltagare.
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, ApiError, type GamePublic, type Me, type PlayerPublic } from '../../api/client'
import { routes } from '../../App'
import { Avatar, formatTime, phaseText, useGameEvents, type MyGuess } from '../reveal/common/shared'
import '../reveal/common/h.css'

type Loaded = { game: GamePublic; me: Me; guesses: MyGuess[] }

export default function GuessPage() {
  const { code = '' } = useParams()
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState<ApiError | null>(null)

  const load = useCallback(async () => {
    try {
      const [game, me, guesses] = await Promise.all([
        api<GamePublic>(`/api/games/${code}`),
        api<Me>(`/api/games/${code}/me`),
        api<MyGuess[]>(`/api/games/${code}/me/guesses`),
      ])
      setData({ game, me, guesses })
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(0, 'Något gick fel. Försök igen.'))
    }
  }, [code])

  useEffect(() => {
    load()
  }, [load])
  useGameEvents(code, { phase: () => load() })

  if (error) {
    return (
      <main className="h-page h-center">
        <h1>🕵️ Krismötet</h1>
        <p className="h-error">{error.message}</p>
        {error.status === 401 && (
          <Link className="h-btn" to={routes.join(code)}>
            🚀 Gå med eller logga in
          </Link>
        )}
      </main>
    )
  }
  if (!data) return <main className="h-page h-center">Laddar…</main>

  const { game, me, guesses } = data
  const others = game.players.filter((p) => p.id !== me.player.id)
  const byTarget = new Map(guesses.map((g) => [g.targetId, g]))
  const open = game.phase === 'active'
  const done = others.filter((p) => byTarget.has(p.id)).length

  return (
    <main className="h-page">
      <p>
        <Link to={routes.home(code)} className="h-muted">
          ← Tillbaka
        </Link>
      </p>
      <h1>🕵️ Krismötet</h1>
      <p className="h-lead">
        Vad tror du att de andra har för hemligt uppdrag? Skriv med egna ord. Du får bara gissa en
        gång per person, och gissningen låses direkt. Om du hade rätt får du veta vid avslöjandet.
      </p>

      {!open && (
        <div className="h-card h-center">
          <p>
            {game.phase === 'lobby' ? phaseText.lobby : '🔒 Gissningen är stängd. '}
            {game.phase !== 'lobby' && phaseText[game.phase]}
          </p>
          {(game.phase === 'reveal' || game.phase === 'finished') && (
            <Link className="h-btn" to={routes.reveal(code)}>
              🎉 Till avslöjandet
            </Link>
          )}
        </div>
      )}

      {others.length > 0 && (
        <>
          <p className="h-muted h-center">
            Du har gissat på {done} av {others.length}
          </p>
          <div className="h-progress" aria-hidden="true">
            <div style={{ width: `${(done / others.length) * 100}%` }} />
          </div>
        </>
      )}
      {others.length === 0 && <p className="h-center">Inga andra deltagare än.</p>}

      {others.map((p) => (
        <GuessCard
          key={p.id}
          code={code}
          target={p}
          guess={byTarget.get(p.id)}
          open={open}
          onSaved={(g) => setData((d) => d && { ...d, guesses: [...d.guesses, g] })}
        />
      ))}
    </main>
  )
}

function GuessCard({
  code,
  target,
  guess,
  open,
  onSaved,
}: {
  code: string
  target: PlayerPublic
  guess?: MyGuess
  open: boolean
  onSaved: (g: MyGuess) => void
}) {
  const [text, setText] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const trimmed = text.trim()

  async function submit() {
    setBusy(true)
    setError('')
    try {
      const saved = await api<MyGuess>(`/api/games/${code}/me/guesses`, {
        body: { targetId: target.id, text: trimmed },
      })
      onSaved(saved)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Något gick fel. Försök igen.')
      setConfirming(false)
    } finally {
      setBusy(false)
    }
  }

  const inputId = `guess-${target.id}`
  return (
    <section className="h-card" aria-label={target.name}>
      <div className="h-row">
        <Avatar player={target} size={52} />
        <div className="h-name">{target.name}</div>
      </div>

      {guess ? (
        <div className="h-locked">
          <div>🔒 Gissning inlämnad</div>
          <div className="h-guess-text">”{guess.text}”</div>
          <div className="h-muted">{formatTime(guess.createdAt)}</div>
        </div>
      ) : !open ? (
        <p className="h-muted">Ingen gissning.</p>
      ) : confirming ? (
        <div className="h-locked">
          <p>
            Säker? Din gissning på <strong>{target.name}</strong> blir:
          </p>
          <div className="h-guess-text">”{trimmed}”</div>
          <p className="h-muted">Den går inte att ändra efteråt.</p>
          <div className="h-actions">
            <button className="h-btn secondary" onClick={() => setConfirming(false)} disabled={busy}>
              ✏️ Ändra
            </button>
            <button className="h-btn good" onClick={submit} disabled={busy}>
              🔒 Lås gissningen
            </button>
          </div>
        </div>
      ) : (
        <>
          <label htmlFor={inputId} className="h-muted" style={{ display: 'block', marginTop: 12 }}>
            Jag tror att {target.name} ska…
          </label>
          <textarea
            id={inputId}
            className="h-textarea"
            maxLength={300}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="t.ex. säga ”banan” tre gånger"
          />
          <button
            className="h-btn wide"
            disabled={trimmed.length === 0}
            onClick={() => setConfirming(true)}
          >
            📨 Skicka gissning
          </button>
        </>
      )}
      {error && <p className="h-error">{error}</p>}
    </section>
  )
}
