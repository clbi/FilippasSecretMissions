// Avslöjandet på storskärm: en deltagare i taget med trumvirvel, sedan topplista med konfetti.
// Alla enheter följer med via SSE; den som har spelledarnyckeln får knappen "Visa nästa".
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, ApiError, hostKey, type GamePublic } from '../../api/client'
import { routes } from '../../App'
import {
  Avatar,
  buttonClass,
  Badge,
  Button,
  Card,
  Confetti,
  Leaderboard,
  Notice,
  Screen,
  Spinner,
  type LeaderboardEntry,
} from '../../components'
import {
  categoryIcon,
  categoryText,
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

  // load() körs ofta flera gånger samtidigt (vid start och vid varje SSE-händelse).
  // Bara det senaste anropet får uppdatera sidan, annars kan ett gammalt 409-svar
  // skriva över ett nyare avslöjande och sidan fastnar på "har inte börjat än".
  const latest = useRef(0)
  const load = useCallback(async () => {
    const call = ++latest.current
    try {
      const r = await api<Reveal>(`/api/games/${code}/reveal`)
      if (call !== latest.current) return
      setReveal(r)
      setWaiting(null)
      setError('')
    } catch (e) {
      if (call !== latest.current) return
      if (e instanceof ApiError && e.status === 409) {
        try {
          const g = await api<GamePublic>(`/api/games/${code}`)
          if (call !== latest.current) return
          // Avslöjandet hann börja mellan anropen: hämta det direkt.
          if (g.phase === 'reveal' || g.phase === 'finished') return void load()
          setWaiting(g)
          setError('')
        } catch (e2) {
          if (call !== latest.current) return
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
      <Screen wide title="🎉 Avslöjandet">
        <Notice tone="danger">{error}</Notice>
      </Screen>
    )
  }

  if (waiting) {
    return (
      <Screen wide>
        <div className="h-drum">
          <div className="h-drum-sticks">🛸</div>
          <h1 className="h-drum-text">Avslöjandet har inte börjat än</h1>
          <p className="h-muted">{phaseText[waiting.phase]} Sidan uppdateras av sig själv.</p>
          {isHost && waiting.phase === 'judging' && (
            <Link className={buttonClass({ large: true })} to={routes.judge(code)}>
              ⚖️ Till bedömningen
            </Link>
          )}
        </div>
      </Screen>
    )
  }

  if (!reveal || shown === null) return <Spinner />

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
    <Screen
      wide
      title="🎉 Avslöjandet"
      aside={
        <div className="h-dots" aria-label={`${visible.length} av ${reveal.total} avslöjade`}>
          {Array.from({ length: reveal.total }, (_, i) => (
            <span key={i} className={i < visible.length ? 'done' : ''} />
          ))}
        </div>
      }
      actions={
        canNext ? (
          <Button large disabled={busy} onClick={next} icon={lastShown ? '🏆' : '🥁'}>
            {lastShown ? 'Visa topplistan' : visible.length === 0 ? 'Visa första' : 'Visa nästa'}
          </Button>
        ) : finished && !showBoard ? (
          <Button large icon="🏆" onClick={() => setShowBoard(true)}>
            Till topplistan
          </Button>
        ) : undefined
      }
    >
      {drumEntry ? (
        <Drumroll entry={drumEntry} />
      ) : finished && showBoard && reveal.scores ? (
        <Results scores={reveal.scores} onShowCards={() => setShowBoard(false)} />
      ) : entry ? (
        <EntryCard key={current} entry={entry} />
      ) : (
        <div className="h-drum">
          <div className="h-drum-sticks">🚀</div>
          <p className="h-drum-text">{reveal.total} hemliga uppdrag ska avslöjas</p>
          <p className="h-muted">{isHost ? 'Tryck på knappen när alla är redo!' : 'Vänta på spelledaren…'}</p>
        </div>
      )}

      {!pending && visible.length > 1 && !(finished && showBoard) && (
        <nav className="h-history" aria-label="Avslöjade deltagare">
          {visible.map((e, i) => (
            <button key={e.player.id} aria-pressed={i === current} onClick={() => setSelected(i)}>
              <Avatar avatar={e.player.avatar} size={22} />
              {e.player.name}
            </button>
          ))}
        </nav>
      )}

      {error && <Notice tone="danger">{error}</Notice>}
    </Screen>
  )
}

function Drumroll({ entry }: { entry: RevealEntry }) {
  return (
    <div className="h-drum" role="status">
      <Avatar avatar={entry.player.avatar} size={120} className="h-shake" />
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
      <Card glow>
        <div className="h-reveal-hero">
          <Avatar avatar={entry.player.avatar} size={110} />
          <h2>{name} hade uppdraget</h2>
          <div className="h-mission">{entry.mission.text}</div>
          <Badge icon={categoryIcon[entry.mission.category]}>{categoryText[entry.mission.category]}</Badge>
          <p className="h-slide-in" style={{ animationDelay: '0.6s', fontSize: '1.2rem' }}>
            {order.length === 0
              ? `🥷 Ingen gissade rätt! ${name} får smygbonus +3`
              : `🎯 ${order.length} av ${entry.guesses.length} gissade rätt`}
          </p>
        </div>
      </Card>

      <div className="h-col">
        <Card title="Gissningarna" icon="🕵️">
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
                  <Avatar avatar={g.guesser.avatar} size={30} />
                  <div style={{ flex: 1 }}>
                    <strong>{g.guesser.name}</strong> <span className="h-muted">{formatTime(g.createdAt)}</span>
                  </div>
                  <span aria-label={g.correct ? 'Rätt' : 'Fel'}>{g.correct ? '✅' : '❌'}</span>
                </div>
                <div className="h-guess-text">”{g.text}”</div>
                {p !== undefined && (
                  <Badge tone="primary" icon={p === 0 ? '🥇' : p === 1 ? '🥈' : '🎯'}>
                    {p === 0 ? 'Först rätt' : p === 1 ? 'Tvåa' : 'Rätt'} +{pointsForPlace(p)}
                  </Badge>
                )}
              </div>
            )
          })}
        </Card>

        <div className="h-slide-in" style={{ animationDelay: '1.2s' }}>
          <Card title={`${name}s logg`} icon="📓">
            {logs.length === 0 ? (
              <p className="h-muted" style={{ margin: 0 }}>
                Inget loggat.
              </p>
            ) : (
              <>
                <p style={{ marginTop: 0 }}>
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
          </Card>
        </div>
      </div>
    </article>
  )
}

function Results({ scores, onShowCards }: { scores: Score[]; onShowCards: () => void }) {
  const sorted = sortScores(scores)
  const placeOf = (s: Score) => sorted.indexOf(s) + 1
  // Pallen visas som 2–1–3
  const podium = [sorted[1], sorted[0], sorted[2]].filter(Boolean) as Score[]
  const entries: LeaderboardEntry[] = sorted.map((s, i) => ({
    id: s.player.id,
    name: s.player.name,
    avatar: s.player.avatar,
    points: s.points,
    place: i + 1,
  }))

  return (
    <section aria-label="Resultat" className="h-results">
      <Confetti burstKey="topplista" pieces={260} durationMs={revealTiming.confettiMs} />
      {sorted[0] && <h2 className="h-winner">🏆 {sorted[0].player.name} vinner!</h2>}
      <div className="h-podium" aria-hidden="true">
        {podium.map((s) => (
          <div key={s.player.id} className={`h-podium-step p${placeOf(s)}`}>
            <Avatar avatar={s.player.avatar} size={placeOf(s) === 1 ? 84 : 64} bob={placeOf(s) === 1} />
            <strong style={{ marginTop: 8 }}>{s.player.name}</strong>
            <div className="h-podium-block">{placeOf(s)}</div>
          </div>
        ))}
      </div>

      <Leaderboard entries={entries} />

      <Card title="Så fick de sina poäng" icon="🧮">
        <ul className="h-points-list">
          {sorted.map((s) => (
            <li key={s.player.id}>
              <strong>{s.player.name}</strong>
              <span className="h-badges">
                <Badge icon="🎯">
                  {s.correctGuesses} rätt, {s.guessPoints} p
                </Badge>
                {s.firstInGameBonus && <Badge tone="warning" icon="⚡">Först i spelet +3</Badge>}
                {s.sneakBonus && <Badge tone="primary" icon="🥷">Smygbonus +3</Badge>}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <div className="h-center">
        <Button variant="secondary" icon="🔎" onClick={onShowCards}>
          Se allas uppdrag och gissningar
        </Button>
      </div>
    </section>
  )
}
