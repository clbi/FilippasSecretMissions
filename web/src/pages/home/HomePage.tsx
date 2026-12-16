// Deltagarens startsida: lobby, mitt uppdrag, logga och nedräkning.
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, ApiError, hostKey, type GamePublic, type Me, type Mission, type Schemas, type Stats } from '../../api/client'
import { routes } from '../../App'
import { AvatarFigure } from '../start/kit/AvatarFigure'
import { useGameEvents } from '../start/kit/useGameEvents'
import { categoryLabel, formatCountdown, formatDate, phaseLabel } from '../start/kit/time'
import { Button, Card, ErrorText, LinkButton, Loading, Page, errorText } from '../start/kit/ui'

type LogEntry = Schemas['LogEntry']
const HIDE_AFTER_MS = 8000

export default function HomePage() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const [me, setMe] = useState<Me | null>(null)
  const [game, setGame] = useState<GamePublic | null>(null)
  const [stats, setStats] = useState<Stats | null>(null)
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [error, setError] = useState<string | null>(null)
  const [clockOffset, setClockOffset] = useState(0)

  const load = useCallback(async () => {
    try {
      const m = await api<Me>(`/api/games/${code}/me`)
      setMe(m)
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        navigate(routes.join(code), { replace: true })
        return
      }
      setError(errorText(e))
      return
    }
    try {
      const [g, s] = await Promise.all([api<GamePublic>(`/api/games/${code}`), api<Stats>(`/api/games/${code}/stats`)])
      setGame(g)
      setStats(s)
      setClockOffset(new Date(s.serverTime).getTime() - Date.now())
      if (g.phase !== 'lobby') setLogs(await api<LogEntry[]>(`/api/games/${code}/me/logs`))
    } catch (e) {
      setError(errorText(e))
    }
  }, [code, navigate])

  useEffect(() => {
    load()
  }, [load])
  useGameEvents(code, () => load())

  if (error && !game) return <Page><ErrorText error={error} /></Page>
  if (!me || !game || !stats) return <Loading />

  const isHost = !!hostKey.get(code)

  return (
    <Page>
      <div className="g-row" style={{ alignItems: 'center', flexWrap: 'nowrap' }}>
        <div style={{ flex: '0 0 auto' }}>
          <AvatarFigure avatar={me.player.avatar} size={64} title={me.player.name} />
        </div>
        <div>
          <h1 style={{ textAlign: 'left', fontSize: '1.4rem' }}>Hej {me.player.name}!</h1>
          <p className="g-muted">
            {game.name} · {phaseLabel[game.phase]}
          </p>
        </div>
      </div>

      {game.phase === 'lobby' && <Lobby game={game} />}

      {game.phase === 'active' && (
        <>
          <Countdown endsAt={stats.endsAt} offset={clockOffset} />
          <MissionCard code={code} />
          <LogCard code={code} logs={logs} stats={stats} onLogged={load} />
          <LinkButton to={routes.guess(code)}>🕵️ Gissa de andras uppdrag</LinkButton>
          <Card title="👥 Uppdragsgruppen">
            <p className="g-muted">
              Hela gruppen har klarat uppdrag <strong>{stats.totalLogs}</strong> gånger.
            </p>
            <PlayerList players={game.players} />
          </Card>
        </>
      )}

      {game.phase === 'judging' && (
        <>
          <Card title="⚖️ Spelledaren bedömer">
            <p className="g-muted">Gissningen är stängd. Nu går spelledaren igenom alla gissningar. Snart är det avslöjande!</p>
          </Card>
          <MissionCard code={code} />
        </>
      )}

      {(game.phase === 'reveal' || game.phase === 'finished') && (
        <LinkButton to={routes.reveal(code)}>{game.phase === 'reveal' ? '🥁 Till avslöjandet' : '🏆 Se topplistan'}</LinkButton>
      )}

      {isHost && (
        <LinkButton to={routes.host(code)} variant="secondary">
          🎛️ Spelledarvyn
        </LinkButton>
      )}
    </Page>
  )
}

function Lobby({ game }: { game: GamePublic }) {
  return (
    <Card title="🛰️ Väntar på start">
      <p className="g-muted">
        Uppdragen delas ut när spelledaren startar spelet{game.startsAt ? `, senast ${formatDate(game.startsAt)}` : ''}. Du behöver inte göra något just nu.
      </p>
      <p className="g-muted">
        {game.players.length} av {game.maxPlayers} är med{game.players.length < 3 ? ` (minst 3 behövs)` : ''}.
      </p>
      <PlayerList players={game.players} />
    </Card>
  )
}

function PlayerList({ players }: { players: GamePublic['players'] }) {
  return (
    <ul className="g-players">
      {players.map((p) => (
        <li key={p.id} className="g-player">
          <AvatarFigure avatar={p.avatar} size={40} title={p.name} />
          {p.name}
          {p.isHost && <span className="g-meta">🎛️ Spelledare</span>}
        </li>
      ))}
    </ul>
  )
}

function Countdown({ endsAt, offset }: { endsAt: string; offset: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const left = new Date(endsAt).getTime() - (now + offset)
  return (
    <Card>
      <div className="g-stat" role="timer" aria-live="off">
        <span>⏳ Gissningen stänger om</span>
        <strong>{formatCountdown(left)}</strong>
        <small className="g-muted">{formatDate(endsAt)}</small>
      </div>
    </Card>
  )
}

/** Uppdraget visas bara efter tryck och döljs igen efter några sekunder. */
function MissionCard({ code }: { code: string }) {
  const [mission, setMission] = useState<Mission | null>(null)
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  async function show() {
    setError(null)
    try {
      let m = mission
      if (!m) {
        m = await api<Mission>(`/api/games/${code}/me/mission`)
        setMission(m)
        api(`/api/games/${code}/me/mission/seen`, { method: 'POST' }).catch(() => {})
      }
      setVisible(true)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setVisible(false), HIDE_AFTER_MS)
    } catch (e) {
      setError(errorText(e))
    }
  }

  function hide() {
    if (timer.current) clearTimeout(timer.current)
    setVisible(false)
  }

  return (
    <Card title="🤫 Mitt hemliga uppdrag">
      {visible && mission ? (
        <>
          <p className="g-muted g-center">{categoryLabel[mission.category]}</p>
          <p className="g-mission">{mission.text}</p>
          <Button variant="secondary" onClick={hide}>
            🙈 Dölj
          </Button>
        </>
      ) : (
        <Button className="g-reveal-btn" onClick={show}>
          👆 Tryck för att visa
        </Button>
      )}
      <p className="g-muted g-center">
        <small>Se till att ingen tittar!</small>
      </p>
      <ErrorText error={error} />
    </Card>
  )
}

function LogCard({ code, logs, stats, onLogged }: { code: string; logs: LogEntry[]; stats: Stats; onLogged: () => void }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const mine = stats.myLogs ?? logs.length
  const goal = stats.goalCount ?? null

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api<LogEntry>(`/api/games/${code}/me/logs`, { body: { note: note.trim() } })
      setNote('')
      setDone(true)
      setTimeout(() => setDone(false), 2500)
      onLogged()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="✅ Jag gjorde det!">
      {goal ? (
        <>
          <p className="g-muted">
            Du har gjort ditt uppdrag <strong>{mine}</strong> av {goal} gånger.
          </p>
          <div className="g-progress" role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(mine, goal)}>
            <div style={{ width: `${Math.min(100, (mine / goal) * 100)}%` }} />
          </div>
        </>
      ) : (
        <p className="g-muted">
          Du har gjort ditt uppdrag <strong>{mine}</strong> {mine === 1 ? 'gång' : 'gånger'}.
        </p>
      )}
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label className="g-field">
          Anteckning (valfri) <small>Bara du ser den, tills avslöjandet</small>
          <textarea className="g-textarea" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Vid middagen, ingen märkte något!" />
        </label>
        <ErrorText error={error} />
        <Button type="submit" disabled={busy}>
          {done ? '🎉 Loggat!' : '✅ Jag gjorde det!'}
        </Button>
      </form>
      {logs.length > 0 && (
        <ul className="g-list" aria-label="Min logg">
          {[...logs].reverse().map((l) => (
            <li key={l.id}>
              <small>{formatDate(l.doneAt)}</small>
              <span>{l.note || '–'}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
