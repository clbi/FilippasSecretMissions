// Avslöjandet på storskärm: en deltagare i taget med trumvirvel, sedan topplista med konfetti.
// Alla enheter följer med via SSE; den som har spelledarnyckeln får knappen "Visa nästa".
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, ApiError, hostKey, type GamePublic } from '../../api/client'
import { routes } from '../../App'
import { Confetti } from './Confetti'
import {
  Avatar,
  correctOrder,
  formatTime,
  phaseText,
  playDrumroll,
  pointsForPlace,
  revealTiming,
  sortScores,
  useGameEvents,
  type Reveal,
  type RevealEntry,
  type Score,
} from './common/shared'
import './common/h.css'

const categoryText = { say: '💬 Säga något', do: '🤸 Göra något' } as const

export default function RevealPage() {
  const { code = '' } = useParams()
  const [reveal, setReveal] = useState<Reveal | null>(null)
  const [waiting, setWaiting] = useState<GamePublic | null>(null)
  const [error, setError] = useState('')
  const [shown, setShown] = useState<number | null>(null) // antal kort som är färdigvisade
  const [drumming, setDrumming] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [showBoard, setShowBoard] = useState(true)
  const isHost = !!hostKey.get(code)
  const playedSound = useRef(false)

  const load = useCallback(async () => {
    try {
      const r = await api<Reveal>(`/api/games/${code}/reveal`)
      setReveal(r)
      setWaiting(null)
      setError('')
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        try {
          setWaiting(await api<GamePublic>(`/api/games/${code}`))
          setError('')
        } catch (e2) {
          setError(e2 instanceof ApiError ? e2.message : 'Något gick fel.')
        }
      } else {
        setError(e instanceof ApiError ? e.message : 'Något gick fel. Försök igen.')
      }
    }
  }, [code])

  useEffect(() => {
    load()
  }, [load])
  useGameEvents(code, { phase: () => load(), reveal: () => load() })

  // Första gången vi får data visas allt som redan avslöjats utan trumvirvel.
  // Kommer det ett nytt kort därefter blir det trumvirvel först.
  const count = reveal?.entries.length ?? 0
  const loaded = reveal !== null
  useEffect(() => {
    if (!loaded) return
    if (shown === null) {
      setShown(count)
      return
    }
    if (count > shown && !drumming) {
      setDrumming(true)
      setSelected(null)
      if (playedSound.current) playDrumroll(revealTiming.drumMs)
      playedSound.current = false
      const t = setTimeout(() => {
        setDrumming(false)
        setShown(count)
      }, revealTiming.drumMs)
      return () => clearTimeout(t)
    }
    // Bara antalet kort styr; en ny hämtning av samma data får inte avbryta trumvirveln.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, count, shown])

  async function next() {
    setBusy(true)
    playedSound.current = true
    try {
      await api(`/api/host/${code}/reveal/next`, { method: 'POST', hostCode: code })
      await load()
    } catch (e) {
      playedSound.current = false
      setError(e instanceof ApiError ? e.message : 'Något gick fel. Försök igen.')
    } finally {
      setBusy(false)
    }
  }

  if (error && !reveal && !waiting) {
    return (
      <main className="h-reveal h-center">
        <h1>🎉 Avslöjandet</h1>
        <p className="h-error">{error}</p>
      </main>
    )
  }

  if (waiting) {
    return (
      <main className="h-reveal h-center">
        <div className="h-drum">
          <div className="h-drum-sticks">🛸</div>
          <h1 className="h-drum-text">Avslöjandet har inte börjat än</h1>
          <p className="h-lead">{phaseText[waiting.phase]} Sidan uppdateras av sig själv.</p>
          {isHost && waiting.phase === 'judging' && (
            <Link className="h-btn" to={routes.judge(code)}>
              ⚖️ Till bedömningen
            </Link>
          )}
        </div>
      </main>
    )
  }

  if (!reveal || shown === null) return <main className="h-reveal h-center">Laddar…</main>

  const finished = reveal.phase === 'finished'
  // Ett nytt kort visas aldrig förrän trumvirveln är klar.
  const pending = drumming || count > shown
  const visible = reveal.entries.slice(0, Math.min(shown, count))
  const drumEntry = pending ? reveal.entries[count - 1] : undefined
  const current = selected ?? visible.length - 1
  const entry = visible[current]
  const canNext = isHost && reveal.phase === 'reveal' && !pending
  const lastShown = reveal.revealIndex >= reveal.total

  return (
    <main className="h-reveal">
      <header className="h-reveal-head">
        <h1>🎉 Avslöjandet</h1>
        <div className="h-dots" aria-label={`${visible.length} av ${reveal.total} avslöjade`}>
          {Array.from({ length: reveal.total }, (_, i) => (
            <span key={i} className={i < visible.length ? 'done' : ''} />
          ))}
        </div>
      </header>

      <div className="h-stage">
        {drumEntry ? (
          <Drumroll entry={drumEntry} />
        ) : finished && showBoard && reveal.scores ? (
          <Leaderboard scores={reveal.scores} onShowCards={() => setShowBoard(false)} />
        ) : entry ? (
          <EntryCard key={current} entry={entry} />
        ) : (
          <div className="h-drum">
            <div className="h-drum-sticks">🚀</div>
            <p className="h-drum-text">
              {reveal.total} hemliga uppdrag ska avslöjas
            </p>
            <p className="h-lead">
              {isHost ? 'Tryck på knappen när alla är redo!' : 'Vänta på spelledaren…'}
            </p>
          </div>
        )}

        {!pending && visible.length > 1 && !(finished && showBoard) && (
          <nav className="h-history" aria-label="Avslöjade deltagare">
            {visible.map((e, i) => (
              <button key={e.player.id} aria-pressed={i === current} onClick={() => setSelected(i)}>
                <Avatar player={e.player} size={28} />
                {e.player.name}
              </button>
            ))}
          </nav>
        )}

        {error && <p className="h-error h-center">{error}</p>}

        <div className="h-reveal-foot">
          {canNext && (
            <button className="h-btn" disabled={busy} onClick={next}>
              {lastShown
                ? '🏆 Visa topplistan'
                : visible.length === 0
                  ? '🥁 Visa första'
                  : '🥁 Visa nästa'}
            </button>
          )}
          {finished && !showBoard && (
            <button className="h-btn" onClick={() => setShowBoard(true)}>
              🏆 Till topplistan
            </button>
          )}
        </div>
      </div>
    </main>
  )
}

function Drumroll({ entry }: { entry: RevealEntry }) {
  return (
    <div className="h-drum" role="status">
      <Avatar player={entry.player} size={140} />
      <div className="h-drum-text">{entry.player.name} hade uppdraget…</div>
      <div className="h-drum-sticks" aria-hidden="true">
        🥁
      </div>
    </div>
  )
}

function EntryCard({ entry }: { entry: RevealEntry }) {
  const order = correctOrder(entry.guesses)
  const place = new Map(order.map((g, i) => [g.id, i]))
  const guesses = [...entry.guesses].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const logs = [...entry.logs].sort((a, b) => a.doneAt.localeCompare(b.doneAt))
  const name = entry.player.name

  return (
    <article className="h-reveal-card" aria-label={`${name}s uppdrag`}>
      <section className="h-card h-reveal-hero">
        <Avatar player={entry.player} size={120} />
        <h2>{name} hade uppdraget</h2>
        <div className="h-mission">{entry.mission.text}</div>
        <span className="h-tag">{categoryText[entry.mission.category]}</span>
        <p className="h-slide-in" style={{ animationDelay: '0.6s', fontSize: '1.2rem' }}>
          {order.length === 0
            ? `🥷 Ingen gissade rätt! ${name} får smygbonus +3`
            : `🎯 ${order.length} av ${entry.guesses.length} gissade rätt`}
        </p>
      </section>

      <div>
        <section className="h-card">
          <h3 style={{ marginTop: 0 }}>🕵️ Gissningarna</h3>
          {guesses.length === 0 && <p className="h-muted">Ingen gissade på {name}.</p>}
          {guesses.map((g, i) => {
            const p = place.get(g.id)
            return (
              <div
                key={g.id}
                className={`h-guess h-slide-in ${g.correct ? 'correct' : 'wrong'}`}
                style={{ animationDelay: `${0.8 + i * 0.35}s` }}
              >
                <div className="h-row">
                  <Avatar player={g.guesser} size={36} />
                  <div style={{ flex: 1 }}>
                    <strong>{g.guesser.name}</strong>{' '}
                    <span className="h-muted">{formatTime(g.createdAt)}</span>
                  </div>
                  <span aria-label={g.correct ? 'Rätt' : 'Fel'}>{g.correct ? '✅' : '❌'}</span>
                </div>
                <div className="h-guess-text">”{g.text}”</div>
                {p !== undefined && (
                  <span className="h-tag">
                    {p === 0 ? '🥇 Först rätt' : p === 1 ? '🥈 Tvåa' : '🎯 Rätt'} +{pointsForPlace(p)}
                  </span>
                )}
              </div>
            )
          })}
        </section>

        <section className="h-card h-slide-in" style={{ animationDelay: '1.2s' }}>
          <h3 style={{ marginTop: 0 }}>📓 {name}s logg</h3>
          {logs.length === 0 ? (
            <p className="h-muted">Inget loggat.</p>
          ) : (
            <>
              <p>
                Gjorde det <strong>{logs.length}</strong> {logs.length === 1 ? 'gång' : 'gånger'}!
              </p>
              <ul style={{ paddingLeft: 20, margin: 0 }}>
                {logs.map((l) => (
                  <li key={l.id} style={{ marginBottom: 6 }}>
                    <span className="h-muted">{formatTime(l.doneAt)}</span>
                    {l.note && <> – {l.note}</>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </article>
  )
}

function Leaderboard({ scores, onShowCards }: { scores: Score[]; onShowCards: () => void }) {
  const sorted = sortScores(scores)
  const top = sorted.slice(0, 3)
  // Pallen visas som 2–1–3
  const podium = [top[1], top[0], top[2]].filter(Boolean) as Score[]
  const placeOf = (s: Score) => sorted.indexOf(s) + 1

  return (
    <section aria-label="Topplistan">
      <Confetti durationMs={revealTiming.confettiMs} />
      {sorted[0] && (
        <h2 className="h-center" style={{ fontSize: 'clamp(1.6rem, 4vw, 3rem)', margin: '0 0 8px' }}>
          🏆 {sorted[0].player.name} vinner!
        </h2>
      )}
      <div className="h-podium">
        {podium.map((s) => (
          <div key={s.player.id} className={`h-podium-step p${placeOf(s)}`}>
            <Avatar player={s.player} size={placeOf(s) === 1 ? 96 : 72} />
            <strong style={{ marginTop: 8 }}>{s.player.name}</strong>
            <div className="h-podium-block">{placeOf(s)}</div>
          </div>
        ))}
      </div>

      <ol className="h-board">
        {sorted.map((s, i) => (
          <li key={s.player.id} style={{ animationDelay: `${1.5 + i * 0.15}s` }}>
            <span className="h-rank">{i + 1}</span>
            <Avatar player={s.player} size={44} />
            <div>
              <strong>{s.player.name}</strong>
              <div className="h-badges">
                <span className="h-tag">
                  🎯 {s.correctGuesses} rätt ({s.guessPoints} p)
                </span>
                {s.firstInGameBonus && <span className="h-tag">⚡ Först i spelet +3</span>}
                {s.sneakBonus && <span className="h-tag">🥷 Smygbonus +3</span>}
              </div>
            </div>
            <span className="h-points">{s.points} p</span>
          </li>
        ))}
      </ol>
      <p className="h-center">
        <button className="h-btn secondary" onClick={onShowCards}>
          🔎 Se allas uppdrag och gissningar
        </button>
      </p>
    </section>
  )
}
