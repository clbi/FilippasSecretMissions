// Spelledarens bedömning: en deltagare i taget, uppdraget och alla gissningar, Rätt eller Fel.
import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api, ApiError, hostKey } from '../../api/client'
import { routes } from '../../App'
import { Avatar, Badge, Button, buttonClass, Card, Notice, ProgressBar, Screen, Spinner } from '../../components'
import {
  categoryIcon,
  categoryText,
  formatTime,
  phaseText,
  useGameEvents,
  type HostView,
  type JudgingTarget,
} from '../reveal/common/shared'
import '../reveal/common/h.css'

export default function JudgePage() {
  const { code = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [view, setView] = useState<HostView | null>(null)
  const [targets, setTargets] = useState<JudgingTarget[] | null>(null)
  const [index, setIndex] = useState(0)
  const [error, setError] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [confirmClose, setConfirmClose] = useState(false)

  // Spelledarlänken kan ha nyckeln efter #, precis som /h/KOD#nyckel.
  useEffect(() => {
    const key = location.hash.replace(/^#/, '')
    if (key) {
      hostKey.set(code, key)
      navigate(location.pathname, { replace: true })
    }
  }, [code, location.hash, location.pathname, navigate])

  const load = useCallback(async () => {
    try {
      const v = await api<HostView>(`/api/host/${code}`, { hostCode: code })
      setView(v)
      if (v.game.phase === 'judging') {
        setTargets(await api<JudgingTarget[]>(`/api/host/${code}/judging`, { hostCode: code }))
      }
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(0, 'Något gick fel. Försök igen.'))
    }
  }, [code])

  useEffect(() => {
    load()
  }, [load])
  useGameEvents(code, { phase: () => load() })

  async function judge(guessId: number, correct: boolean) {
    setActionError('')
    const before = targets
    setTargets(
      (ts) =>
        ts &&
        ts.map((t) => ({
          ...t,
          guesses: t.guesses.map((g) => (g.id === guessId ? { ...g, correct } : g)),
        })),
    )
    try {
      await api(`/api/host/${code}/judging/${guessId}`, {
        method: 'PUT',
        body: { correct },
        hostCode: code,
      })
    } catch (e) {
      setTargets(before)
      setActionError(e instanceof ApiError ? e.message : 'Något gick fel. Försök igen.')
    }
  }

  async function post(path: string, then: () => void) {
    setBusy(true)
    setActionError('')
    try {
      await api(`/api/host/${code}/${path}`, { method: 'POST', hostCode: code })
      then()
    } catch (e) {
      setActionError(e instanceof ApiError ? e.message : 'Något gick fel. Försök igen.')
    } finally {
      setBusy(false)
    }
  }

  const back = (
    <Link to={routes.host(code)} className={buttonClass({ variant: 'ghost' })}>
      ← Spelledarvyn
    </Link>
  )

  if (error) {
    return (
      <Screen kicker="Spelledare" title="⚖️ Bedöm gissningar">
        <Notice tone="danger">{error.message}</Notice>
        {error.status === 401 && (
          <Notice>Öppna spelledarlänken du fick när du skapade spelet, så kommer du rätt.</Notice>
        )}
      </Screen>
    )
  }
  if (!view) return <Spinner />

  const phase = view.game.phase
  if (phase !== 'judging') {
    return (
      <Screen kicker="Spelledare" title="⚖️ Bedöm gissningar" aside={back}>
        <Notice icon="⏳">{phaseText[phase]}</Notice>
        {phase === 'active' && (
          <Card title="Gissningen är fortfarande öppen" icon="🕵️">
            <p style={{ marginTop: 0 }}>
              Den stängs vid slutdatum, eller när alla har gissat på alla. Vill du stänga den nu?
            </p>
            {confirmClose ? (
              <>
                <p>
                  <strong>Säker?</strong> Ingen kan gissa mer efter det.
                </p>
                <div className="h-actions">
                  <Button variant="secondary" onClick={() => setConfirmClose(false)}>
                    Nej, vänta
                  </Button>
                  <Button variant="danger" icon="🔒" disabled={busy} onClick={() => post('close-guessing', load)}>
                    Ja, stäng
                  </Button>
                </div>
              </>
            ) : (
              <Button variant="danger" block icon="🔒" onClick={() => setConfirmClose(true)}>
                Stäng gissningen nu
              </Button>
            )}
          </Card>
        )}
        {(phase === 'reveal' || phase === 'finished') && (
          <Link className={buttonClass({ block: true, large: true })} to={routes.reveal(code)}>
            🎉 Till avslöjandet
          </Link>
        )}
        {actionError && <Notice tone="danger">{actionError}</Notice>}
      </Screen>
    )
  }
  if (!targets) return <Spinner />

  const allGuesses = targets.flatMap((t) => t.guesses)
  const judged = allGuesses.filter((g) => g.correct !== null && g.correct !== undefined).length
  const allJudged = judged === allGuesses.length
  const atSummary = index >= targets.length
  const target = targets[Math.min(index, targets.length - 1)]

  return (
    <Screen kicker="Spelledare" title="⚖️ Bedöm gissningar" aside={back}>
      <p className="h-muted" style={{ margin: 0 }}>
        Läs uppdraget och tryck Rätt om gissningen betyder ungefär samma sak. Det behöver inte vara
        exakt samma ord.
      </p>
      <ProgressBar value={judged} max={allGuesses.length} label="Bedömda gissningar" />

      {atSummary || !target ? (
        allJudged ? (
          <Card glow>
            <div className="h-center">
              <p style={{ fontSize: '2.5rem', margin: 0 }}>🎉</p>
              <h2>Allt är bedömt!</h2>
              <p>Nu kan ni samlas runt en surfplatta eller dator och börja avslöjandet.</p>
              <Button
                block
                large
                icon="🥁"
                disabled={busy}
                onClick={() => post('reveal/start', () => navigate(routes.reveal(code)))}
              >
                Börja avslöjandet
              </Button>
            </div>
          </Card>
        ) : (
          <Card title="Nästan klart" icon="⏳">
            <p>{allGuesses.length - judged} gissningar är inte bedömda än.</p>
            <Button
              block
              icon="👉"
              onClick={() =>
                setIndex(Math.max(0, targets.findIndex((t) => t.guesses.some((g) => g.correct == null))))
              }
            >
              Visa nästa obedömda
            </Button>
          </Card>
        )
      ) : (
        <div role="region" aria-label={`Bedöm ${target.target.name}`}>
          <Card>
            <p className="h-muted" style={{ marginTop: 0 }}>
              Deltagare {index + 1} av {targets.length}
            </p>
            <div className="h-row">
              <Avatar avatar={target.target.avatar} size={52} />
              <div className="h-name">{target.target.name} hade uppdraget:</div>
            </div>
            <div className="h-mission">{target.mission.text}</div>
            <Badge icon={categoryIcon[target.mission.category]}>{categoryText[target.mission.category]}</Badge>

            {target.guesses.length === 0 && (
              <p className="h-center">Ingen gissade på {target.target.name}. 🤫</p>
            )}
            {target.guesses.map((g) => (
              <div
                key={g.id}
                className={`h-guess ${g.correct === true ? 'correct' : g.correct === false ? 'wrong' : ''}`}
              >
                <div className="h-row">
                  <Avatar avatar={g.guesser.avatar} size={30} />
                  <div>
                    <strong>{g.guesser.name}</strong> gissade{' '}
                    <span className="h-muted">{formatTime(g.createdAt)}</span>
                  </div>
                </div>
                <div className="h-guess-text">”{g.text}”</div>
                <div className="h-actions" role="group" aria-label={`Bedöm ${g.guesser.name}s gissning`}>
                  <Button
                    variant={g.correct === true ? 'primary' : 'secondary'}
                    aria-pressed={g.correct === true}
                    icon="✅"
                    onClick={() => judge(g.id, true)}
                  >
                    Rätt
                  </Button>
                  <Button
                    variant={g.correct === false ? 'danger' : 'secondary'}
                    aria-pressed={g.correct === false}
                    icon="❌"
                    onClick={() => judge(g.id, false)}
                  >
                    Fel
                  </Button>
                </div>
              </div>
            ))}

            <div className="h-actions" style={{ marginTop: 18 }}>
              <Button variant="secondary" disabled={index === 0} onClick={() => setIndex((i) => i - 1)}>
                ← Förra
              </Button>
              <Button
                disabled={target.guesses.some((g) => g.correct == null)}
                onClick={() => setIndex((i) => i + 1)}
              >
                {index + 1 < targets.length ? 'Nästa →' : 'Klar →'}
              </Button>
            </div>
          </Card>
        </div>
      )}
      {actionError && <Notice tone="danger">{actionError}</Notice>}
    </Screen>
  )
}
