// Spelledarens bedömning: en deltagare i taget, uppdraget och alla gissningar, Rätt eller Fel.
import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api, ApiError, hostKey } from '../../api/client'
import { routes } from '../../App'
import {
  Avatar,
  formatTime,
  phaseText,
  useGameEvents,
  type HostView,
  type JudgingTarget,
} from '../reveal/common/shared'
import '../reveal/common/h.css'

const categoryText = { say: '💬 Säga något', do: '🤸 Göra något' } as const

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

  if (error) {
    return (
      <main className="h-page h-center">
        <h1>⚖️ Bedöm gissningar</h1>
        <p className="h-error">{error.message}</p>
        {error.status === 401 && (
          <p>Öppna spelledarlänken du fick när du skapade spelet, så kommer du rätt.</p>
        )}
      </main>
    )
  }
  if (!view) return <main className="h-page h-center">Laddar…</main>

  const phase = view.game.phase
  if (phase !== 'judging') {
    return (
      <main className="h-page h-center">
        <p>
          <Link to={routes.host(code)} className="h-muted">
            ← Spelledarvyn
          </Link>
        </p>
        <h1>⚖️ Bedöm gissningar</h1>
        <p className="h-lead">{phaseText[phase]}</p>
        {phase === 'active' && (
          <div className="h-card">
            <p>
              Gissningen är fortfarande öppen. Den stängs vid slutdatum, eller när alla har gissat på
              alla. Vill du stänga den nu?
            </p>
            {confirmClose ? (
              <>
                <p>
                  <strong>Säker?</strong> Ingen kan gissa mer efter det.
                </p>
                <div className="h-actions">
                  <button className="h-btn secondary" onClick={() => setConfirmClose(false)}>
                    Nej, vänta
                  </button>
                  <button
                    className="h-btn bad"
                    disabled={busy}
                    onClick={() => post('close-guessing', load)}
                  >
                    🔒 Ja, stäng
                  </button>
                </div>
              </>
            ) : (
              <button className="h-btn bad wide" onClick={() => setConfirmClose(true)}>
                🔒 Stäng gissningen nu
              </button>
            )}
          </div>
        )}
        {(phase === 'reveal' || phase === 'finished') && (
          <Link className="h-btn" to={routes.reveal(code)}>
            🎉 Till avslöjandet
          </Link>
        )}
        {actionError && <p className="h-error">{actionError}</p>}
      </main>
    )
  }
  if (!targets) return <main className="h-page h-center">Laddar…</main>

  const allGuesses = targets.flatMap((t) => t.guesses)
  const judged = allGuesses.filter((g) => g.correct !== null && g.correct !== undefined).length
  const allJudged = judged === allGuesses.length
  const atSummary = index >= targets.length
  const target = targets[Math.min(index, targets.length - 1)]

  return (
    <main className="h-page">
      <p>
        <Link to={routes.host(code)} className="h-muted">
          ← Spelledarvyn
        </Link>
      </p>
      <h1>⚖️ Bedöm gissningar</h1>
      <p className="h-lead">
        Läs uppdraget och tryck Rätt om gissningen betyder ungefär samma sak. Det behöver inte vara
        exakt samma ord.
      </p>
      <p className="h-muted h-center">
        {judged} av {allGuesses.length} gissningar bedömda
      </p>
      <div className="h-progress" aria-hidden="true">
        <div style={{ width: `${allGuesses.length ? (judged / allGuesses.length) * 100 : 100}%` }} />
      </div>

      {atSummary || !target ? (
        <section className="h-card h-center">
          {allJudged ? (
            <>
              <p style={{ fontSize: '2.5rem', margin: 0 }}>🎉</p>
              <h2>Allt är bedömt!</h2>
              <p>Nu kan ni samlas runt en surfplatta eller dator och börja avslöjandet.</p>
              <button
                className="h-btn wide"
                disabled={busy}
                onClick={() => post('reveal/start', () => navigate(routes.reveal(code)))}
              >
                🥁 Börja avslöjandet
              </button>
            </>
          ) : (
            <>
              <h2>Nästan klart</h2>
              <p>{allGuesses.length - judged} gissningar är inte bedömda än.</p>
              <button
                className="h-btn wide"
                onClick={() =>
                  setIndex(Math.max(0, targets.findIndex((t) => t.guesses.some((g) => g.correct == null))))
                }
              >
                👉 Visa nästa obedömda
              </button>
            </>
          )}
        </section>
      ) : (
        <section className="h-card" aria-label={`Bedöm ${target.target.name}`}>
          <p className="h-muted">
            Deltagare {index + 1} av {targets.length}
          </p>
          <div className="h-row">
            <Avatar player={target.target} size={60} />
            <div className="h-name">{target.target.name} hade uppdraget:</div>
          </div>
          <div className="h-mission">{target.mission.text}</div>
          <span className="h-tag">{categoryText[target.mission.category]}</span>

          {target.guesses.length === 0 && (
            <p className="h-center">Ingen gissade på {target.target.name}. 🤫</p>
          )}
          {target.guesses.map((g) => (
            <div
              key={g.id}
              className={`h-guess ${g.correct === true ? 'correct' : g.correct === false ? 'wrong' : ''}`}
            >
              <div className="h-row">
                <Avatar player={g.guesser} size={36} />
                <div>
                  <strong>{g.guesser.name}</strong> gissade{' '}
                  <span className="h-muted">{formatTime(g.createdAt)}</span>
                </div>
              </div>
              <div className="h-guess-text">”{g.text}”</div>
              <div className="h-actions" role="group" aria-label={`Bedöm ${g.guesser.name}s gissning`}>
                <button
                  className={`h-btn ${g.correct === true ? 'good' : 'secondary'}`}
                  aria-pressed={g.correct === true}
                  onClick={() => judge(g.id, true)}
                >
                  ✅ Rätt
                </button>
                <button
                  className={`h-btn ${g.correct === false ? 'bad' : 'secondary'}`}
                  aria-pressed={g.correct === false}
                  onClick={() => judge(g.id, false)}
                >
                  ❌ Fel
                </button>
              </div>
            </div>
          ))}

          <div className="h-actions" style={{ marginTop: 18 }}>
            <button
              className="h-btn secondary"
              disabled={index === 0}
              onClick={() => setIndex((i) => i - 1)}
            >
              ← Förra
            </button>
            <button
              className="h-btn"
              disabled={target.guesses.some((g) => g.correct == null)}
              onClick={() => setIndex((i) => i + 1)}
            >
              {index + 1 < targets.length ? 'Nästa →' : 'Klar →'}
            </button>
          </div>
        </section>
      )}
      {actionError && <p className="h-error h-center">{actionError}</p>}
    </main>
  )
}
