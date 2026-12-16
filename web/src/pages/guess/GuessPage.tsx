// Krismötet: gissa vilket uppdrag de andra har. En låst fritextgissning per deltagare.
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, ApiError, type GamePublic, type Me, type PlayerPublic } from '../../api/client'
import { routes } from '../../App'
import { Avatar, Button, buttonClass, Card, Notice, ProgressBar, Screen, Spinner, Stack, TextArea } from '../../components'
import { formatTime, phaseText, useGameEvents, type MyGuess } from '../reveal/common/shared'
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
      <Screen kicker="Krismötet" title="🕵️ Gissa">
        <Notice tone="danger">{error.message}</Notice>
        {error.status === 401 && (
          <Link className={buttonClass({ block: true })} to={routes.join(code)}>
            🚀 Gå med eller logga in
          </Link>
        )}
      </Screen>
    )
  }
  if (!data) return <Spinner />

  const { game, me, guesses } = data
  const others = game.players.filter((p) => p.id !== me.player.id)
  const byTarget = new Map(guesses.map((g) => [g.targetId, g]))
  const open = game.phase === 'active'
  const done = others.filter((p) => byTarget.has(p.id)).length

  return (
    <Screen
      kicker="Krismötet"
      title="🕵️ Gissa"
      aside={
        <Link to={routes.home(code)} className={buttonClass({ variant: 'ghost' })}>
          ← Tillbaka
        </Link>
      }
    >
      <p className="h-muted" style={{ margin: 0 }}>
        Vad tror du att de andra har för hemligt uppdrag? Skriv med egna ord. Du får bara gissa en
        gång per person, och gissningen låses direkt. Om du hade rätt får du veta vid avslöjandet.
      </p>

      {!open && (
        <Notice tone={game.phase === 'lobby' ? 'info' : 'warning'} icon={game.phase === 'lobby' ? '⏳' : '🔒'}>
          {game.phase === 'lobby' ? phaseText.lobby : `Gissningen är stängd. ${phaseText[game.phase]}`}
          {(game.phase === 'reveal' || game.phase === 'finished') && (
            <div style={{ marginTop: 12 }}>
              <Link className={buttonClass()} to={routes.reveal(code)}>
                🎉 Till avslöjandet
              </Link>
            </div>
          )}
        </Notice>
      )}

      {others.length > 0 ? (
        <ProgressBar value={done} max={others.length} label="Du har gissat på" />
      ) : (
        <Notice>Inga andra deltagare än.</Notice>
      )}

      <Stack>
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
      </Stack>
    </Screen>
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

  return (
    <div role="region" aria-label={target.name}>
      <Card glow={confirming}>
        <div className="h-row">
          <Avatar avatar={target.avatar} size={44} />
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
            <p style={{ marginTop: 0 }}>
              Säker? Din gissning på <strong>{target.name}</strong> blir:
            </p>
            <div className="h-guess-text">”{trimmed}”</div>
            <p className="h-muted">Den går inte att ändra efteråt.</p>
            <div className="h-actions">
              <Button variant="secondary" icon="✏️" onClick={() => setConfirming(false)} disabled={busy}>
                Ändra
              </Button>
              <Button icon="🔒" onClick={submit} disabled={busy}>
                Lås gissningen
              </Button>
            </div>
          </div>
        ) : (
          <div style={{ marginTop: 12 }}>
            <TextArea
              label={`Jag tror att ${target.name} ska…`}
              maxLength={300}
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="t.ex. säga ”banan” tre gånger"
            />
            <div style={{ marginTop: 12 }}>
              <Button block icon="📨" disabled={trimmed.length === 0} onClick={() => setConfirming(true)}>
                Skicka gissning
              </Button>
            </div>
          </div>
        )}
        {error && (
          <div style={{ marginTop: 12 }}>
            <Notice tone="danger">{error}</Notice>
          </div>
        )}
      </Card>
    </div>
  )
}
