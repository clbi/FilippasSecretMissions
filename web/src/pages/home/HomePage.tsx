// Deltagarens startsida: lobby, mitt uppdrag, logga och nedräkning.
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, ApiError, hostKey, type GamePublic, type Me, type Mission, type Schemas, type Stats } from '../../api/client'
import { routes } from '../../App'
import { Avatar, Countdown as DsCountdown, ProgressBar, Stat, TapToReveal, TextArea, ThemeProvider } from '../../components'
import { useGameEvents } from '../start/kit/useGameEvents'
import { categoryLabel, formatDate, phaseLabel } from '../start/kit/time'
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
    <ThemeProvider theme={game.theme}>
    <Page>
      <div className="g-center">
        <Avatar avatar={me.player.avatar} size={72} name={me.player.name} bob />
        <h1>Hej {me.player.name}!</h1>
        <p className="g-muted">
          {game.name} · {phaseLabel[game.phase]}
        </p>
      </div>

      {game.phase === 'lobby' && <Lobby game={game} />}

      {game.phase === 'active' && (
        <>
          <Countdown endsAt={stats.endsAt} offset={clockOffset} />
          <MissionCard code={code} />
          <LogCard code={code} logs={logs} stats={stats} onLogged={load} />
          <LinkButton to={routes.guess(code)}>🕵️ Gissa de andras uppdrag</LinkButton>
          <Card title="👥 Uppdragsgruppen">
            <Stat value={stats.totalLogs} label="gånger har gruppen klarat sina uppdrag" />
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
    </ThemeProvider>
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
          <Avatar avatar={p.avatar} size={40} />
          {p.name}
          {p.isHost && <span className="g-meta">🎛️ Spelledare</span>}
        </li>
      ))}
    </ul>
  )
}

function Countdown({ endsAt, offset }: { endsAt: string; offset: number }) {
  // offset = serverns klocka minus telefonens, så att nedräkningen stämmer även om telefonen går fel.
  const to = new Date(new Date(endsAt).getTime() - offset)
  return (
    <Card title="⏳ Gissningen stänger om">
      <DsCountdown to={to} label="Tid kvar tills gissningen stänger" />
      <p className="g-muted g-center">
        <small>{formatDate(endsAt)}</small>
      </p>
    </Card>
  )
}

/** Uppdraget hämtas först vid tryck och döljs igen efter några sekunder. */
function MissionCard({ code }: { code: string }) {
  const [mission, setMission] = useState<Mission | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function fetchMission() {
    if (mission) return
    setError(null)
    try {
      setMission(await api<Mission>(`/api/games/${code}/me/mission`))
      api(`/api/games/${code}/me/mission/seen`, { method: 'POST' }).catch(() => {})
    } catch (e) {
      setError(errorText(e))
    }
  }

  return (
    <Card title="🤫 Mitt hemliga uppdrag">
      <TapToReveal hideAfterMs={HIDE_AFTER_MS} onReveal={fetchMission}>
        {mission ? (
          <>
            <span className="g-muted g-center">{categoryLabel[mission.category]}</span>
            <span className="g-mission">{mission.text}</span>
          </>
        ) : (
          <span>🛰️ Hämtar …</span>
        )}
      </TapToReveal>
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
        <ProgressBar value={mine} max={goal} label="🎯 Mot målet" />
      ) : (
        <p className="g-muted">
          Du har gjort ditt uppdrag <strong>{mine}</strong> {mine === 1 ? 'gång' : 'gånger'}.
        </p>
      )}
      <form onSubmit={submit} className="g-form">
        <TextArea
          label="Anteckning (valfri)"
          hint="Bara du ser den, tills avslöjandet"
          maxLength={200}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Vid middagen, ingen märkte något!"
        />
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
