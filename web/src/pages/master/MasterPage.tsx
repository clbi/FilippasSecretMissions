// /master: administratörens inloggning och dashboard över hela appen.
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../../api/client'
import { Badge, Button, Card, Notice, Screen, Spinner, Stat, TextField } from '../../components'
import { suspects } from '../../mordgata/content/suspects'
import { masterApi, type MasterDashboard, type MasterDay } from './api'
import './master.css'

type State = { kind: 'loading' } | { kind: 'login' } | { kind: 'in'; email: string }

export default function MasterPage() {
  const [state, setState] = useState<State>({ kind: 'loading' })

  useEffect(() => {
    document.title = 'Master – Filippas Secret Missions'
    masterApi
      .me()
      .then((me) => setState({ kind: 'in', email: me.email }))
      .catch(() => setState({ kind: 'login' }))
  }, [])

  if (state.kind === 'loading') {
    return (
      <Screen title="Master">
        <Spinner />
      </Screen>
    )
  }
  if (state.kind === 'login') {
    return <Login onDone={(email) => setState({ kind: 'in', email })} />
  }
  return <Dashboard email={state.email} onLogout={() => setState({ kind: 'login' })} />
}

function Login({ onDone }: { onDone: (email: string) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const me = await masterApi.login(email, password)
      onDone(me.email)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Något gick fel. Försök igen.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen kicker="Uppdragskontroll" title="Master">
      <Card title="Logga in" icon="🔐">
        <form className="master-login" onSubmit={submit}>
          <TextField
            label="E-post"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <TextField
            label="Lösenord"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {error && <Notice tone="danger">{error}</Notice>}
          <Button type="submit" block disabled={busy}>
            {busy ? 'Loggar in…' : 'Logga in'}
          </Button>
        </form>
      </Card>
    </Screen>
  )
}

const phaseLabel: Record<string, string> = {
  lobby: 'Väntrum',
  active: 'Pågår',
  judging: 'Bedömning',
  reveal: 'Avslöjande',
  finished: 'Avslutat',
}
const levelLabel: Record<string, string> = { easy: 'Lätt', medium: 'Mellan', hard: 'Svår' }
const categoryLabel: Record<string, string> = { say: 'Säga', do: 'Göra' }
const themeLabel: Record<string, string> = { space: 'Rymd', christmas: 'Jul' }

const nf = new Intl.NumberFormat('sv-SE')
const n = (v: number) => nf.format(v)
const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)} %` : '–')
const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Stockholm' })

function Dashboard({ email, onLogout }: { email: string; onLogout: () => void }) {
  const [data, setData] = useState<MasterDashboard | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    masterApi
      .dashboard()
      .then((d) => {
        setData(d)
        setError(null)
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) onLogout()
        else setError(err instanceof ApiError ? err.message : 'Kunde inte hämta statistiken.')
      })
  }, [onLogout])

  useEffect(() => {
    load()
    const t = window.setInterval(load, 60_000)
    return () => window.clearInterval(t)
  }, [load])

  async function logout() {
    await masterApi.logout().catch(() => undefined)
    onLogout()
  }

  return (
    <Screen
      wide
      kicker="Uppdragskontroll"
      title="Master"
      aside={
        <div className="master-user">
          <span className="master-muted">{email}</span>
          <Button variant="ghost" onClick={load}>
            Uppdatera
          </Button>
          <Button variant="secondary" onClick={logout}>
            Logga ut
          </Button>
        </div>
      }
    >
      {error && <Notice tone="danger">{error}</Notice>}
      {!data ? <Spinner /> : <DashboardBody d={data} />}
    </Screen>
  )
}

function DashboardBody({ d }: { d: MasterDashboard }) {
  const t = d.totals
  const running = (t.gamesByPhase.active ?? 0) + (t.gamesByPhase.judging ?? 0) + (t.gamesByPhase.reveal ?? 0)
  const m = d.mystery

  return (
    <div className="master-grid">
      <section className="master-tiles master-span" aria-label="Nyckeltal">
        <Tile value={n(t.games)} label="Spel skapade" sub={`${n(t.gamesLast7Days)} senaste 7 dagarna`} />
        <Tile value={n(running)} label="Spel igång" sub={`${n(t.gamesByPhase.lobby ?? 0)} i väntrummet`} />
        <Tile value={n(t.gamesByPhase.finished ?? 0)} label="Spel avslutade" />
        <Tile value={n(t.players)} label="Deltagare" sub={`${n(t.playersLast7Days)} senaste 7 dagarna`} />
        <Tile
          value={t.avgPlayersPerGame.toLocaleString('sv-SE', { maximumFractionDigits: 1 })}
          label="Deltagare per spel"
        />
        <Tile
          value={n(t.guesses)}
          label="Gissningar"
          sub={`${pct(t.guessesCorrect, t.guessesJudged)} rätt av bedömda`}
        />
        <Tile value={n(t.missionLogs)} label="Utförda uppdrag (logg)" />
        <Tile value={n(m.investigators)} label="Utredare i mordgåtan" sub={`${n(m.solved)} har löst den`} />
      </section>

      <Card title="Aktivitet senaste 30 dagarna" icon="📈">
        <ActivityChart days={d.activity} metric="games" label="Nya spel" />
        <ActivityChart days={d.activity} metric="players" label="Nya deltagare" />
        <ActivityChart days={d.activity} metric="guesses" label="Gissningar" />
        <ActivityChart days={d.activity} metric="mysteryGuesses" label="Anklagelser i mordgåtan" />
      </Card>

      <Card title="Spelen just nu" icon="🛰️">
        <Bars
          rows={['lobby', 'active', 'judging', 'reveal', 'finished'].map((k) => ({
            label: phaseLabel[k],
            value: t.gamesByPhase[k] ?? 0,
          }))}
        />
        <h3 className="master-h3">Svårighetsgrad</h3>
        <Bars rows={d.gamesByDifficulty.map((x) => ({ label: levelLabel[x.key] ?? x.key, value: x.count }))} />
        <h3 className="master-h3">Tema</h3>
        <Bars rows={d.gamesByTheme.map((x) => ({ label: themeLabel[x.key] ?? x.key, value: x.count }))} />
        <h3 className="master-h3">Antal deltagare per spel</h3>
        <Bars rows={d.gameSizes.map((x) => ({ label: `${x.players} st`, value: x.games }))} unit="spel" />
      </Card>

      <Card title="Uppdrag" icon="🎯">
        <div className="master-tiles master-tiles--small">
          <Stat value={n(t.assignments)} label="Utdelade" />
          <Stat value={pct(t.assignmentsSeen, t.assignments)} label="Har öppnat sitt uppdrag" />
          <Stat value={n(t.bankMissions)} label="I banken" />
          <Stat value={n(t.customMissions)} label="Egna uppdrag" />
          <Stat value={n(t.excludedMissions)} label="Bortvalda" />
        </div>
        <h3 className="master-h3">Utdelade per nivå och typ</h3>
        <Bars
          rows={d.assignmentsByCategory.map((x) => ({
            label: `${levelLabel[x.level] ?? x.level} · ${categoryLabel[x.category] ?? x.category}`,
            value: x.count,
          }))}
        />
      </Card>

      <Card title="Gissningar" icon="🔍">
        <div className="master-tiles master-tiles--small">
          <Stat value={n(t.guesses)} label="Totalt" />
          <Stat value={n(t.guessesJudged)} label="Bedömda" />
          <Stat value={n(t.guessesCorrect)} label="Rätt" />
          <Stat value={pct(t.guessesCorrect, t.guessesJudged)} label="Träffsäkerhet" />
        </div>
      </Card>

      <div className="master-span">
        <Card title="Senaste spelen" icon="🗂️">
          <div className="master-table-wrap">
            <table className="master-table">
              <thead>
                <tr>
                  <th>Spel</th>
                  <th>Fas</th>
                  <th>Nivå</th>
                  <th className="num">Deltagare</th>
                  <th className="num">Sett uppdrag</th>
                  <th className="num">Loggat</th>
                  <th className="num">Gissningar</th>
                  <th className="num">Rätt</th>
                  <th>Skapat</th>
                  <th>Slutar</th>
                </tr>
              </thead>
              <tbody>
                {d.recentGames.length === 0 && (
                  <tr>
                    <td colSpan={10} className="master-muted">
                      Inga spel än.
                    </td>
                  </tr>
                )}
                {d.recentGames.map((g, i) => (
                  <tr key={i}>
                    <td>{g.name}</td>
                    <td>
                      <Badge tone={g.phase === 'active' ? 'primary' : undefined}>
                        {phaseLabel[g.phase] ?? g.phase}
                      </Badge>
                    </td>
                    <td>{levelLabel[g.difficulty] ?? g.difficulty}</td>
                    <td className="num">{g.players}</td>
                    <td className="num">{g.missionsSeen}</td>
                    <td className="num">{g.logs}</td>
                    <td className="num">{g.guesses}</td>
                    <td className="num">{g.guessesCorrect}</td>
                    <td>{dateTime(g.createdAt)}</td>
                    <td>{dateTime(g.endsAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card title="Populäraste uppdragen" icon="🏅">
        <p className="master-muted">Bara spel som nått avslöjandet, och bara uppdrag ur banken.</p>
        {d.topMissions.length === 0 ? (
          <p className="master-muted">Inga avslöjade spel än.</p>
        ) : (
          <ol className="master-list">
            {d.topMissions.map((x, i) => (
              <li key={i}>
                <span>{x.text}</span>
                <span className="master-muted">
                  {levelLabel[x.level]} · {categoryLabel[x.category]} · {x.times} ggr, avslöjat {x.timesGuessed}
                </span>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <Card title="Mordgåtan: Den sista glöggen" icon="💀">
        <div className="master-tiles master-tiles--small">
          <Stat value={n(m.players)} label="Spelare" />
          <Stat value={n(m.guesses)} label="Anklagelser" />
          <Stat value={n(m.solved)} label="Lösta" />
          <Stat
            value={
              m.avgGuessesToSolve ? m.avgGuessesToSolve.toLocaleString('sv-SE', { maximumFractionDigits: 1 }) : '–'
            }
            label="Snitt anklagelser till lösning"
          />
          <Stat value={duration(m.totalActiveSeconds)} label="Total speltid" />
          <Stat value={duration(m.avgActiveSeconds)} label="Speltid per spelare" />
          <Stat value={m.solved ? duration(m.medianSolveSeconds) : '–'} label="Lösningstid (median)" />
          <Stat value={m.solved ? duration(m.fastestSolveSeconds) : '–'} label="Snabbaste lösning" />
        </div>
        <h3 className="master-h3">Länder</h3>
        <Bars rows={m.countries.map((x) => ({ label: countryName(x.key), value: x.count }))} unit="spelare" />
        <h3 className="master-h3">Orter</h3>
        {m.cities.length === 0 ? (
          <p className="master-muted">Inga orter än. De kommer från Cloudflare när platshuvudena är påslagna.</p>
        ) : (
          <Bars rows={m.cities.map((x) => ({ label: placeName(x.key), value: x.count }))} unit="spelare" />
        )}
        <h3 className="master-h3">Mest anklagade</h3>
        <Bars rows={m.suspects.slice(0, 10).map((x) => ({ label: suspectName(x.key), value: x.count }))} />
        <h3 className="master-h3">Topplistan</h3>
        {m.leaderboard.length === 0 ? (
          <p className="master-muted">Ingen har löst gåtan än.</p>
        ) : (
          <ol className="master-list">
            {m.leaderboard.map((e) => (
              <li key={e.rank}>
                <span>
                  {e.rank}. {e.name}
                </span>
                <span className="master-muted">
                  {e.guesses} anklagelser · {duration(e.solveSeconds)} · {dateTime(e.solvedAt)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <div className="master-span">
        <Card title="Utredarna i mordgåtan" icon="🕵️">
          <p className="master-muted">
            De {m.recentPlayers.length} senast aktiva. Speltid räknas medan telefonen är öppen. IP och plats sparas i{' '}
            {m.visitRetentionDays} dagar.
          </p>
          <div className="master-table-wrap">
            <table className="master-table">
              <thead>
                <tr>
                  <th>Namn</th>
                  <th>Startade</th>
                  <th>Senast aktiv</th>
                  <th className="num">Speltid</th>
                  <th className="num">Anklagelser</th>
                  <th className="num">Löst på</th>
                  <th>IP</th>
                  <th>Plats</th>
                </tr>
              </thead>
              <tbody>
                {m.recentPlayers.length === 0 && (
                  <tr>
                    <td colSpan={8} className="master-muted">
                      Inga utredare än.
                    </td>
                  </tr>
                )}
                {m.recentPlayers.map((p, i) => (
                  <tr key={i}>
                    <td>{p.scoreName || <span className="master-muted">–</span>}</td>
                    <td>{dateTime(p.startedAt)}</td>
                    <td>{dateTime(p.lastSeen)}</td>
                    <td className="num">{duration(p.activeSeconds)}</td>
                    <td className="num">{p.guesses}</td>
                    <td className="num">{p.solved ? duration(p.solveSeconds) : '–'}</td>
                    <td>{p.ips.join(', ') || '–'}</td>
                    <td>{p.places.map(placeName).join(' · ') || '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <p className="master-muted master-span">Uppdaterad {dateTime(d.generatedAt)}. Hämtas om varje minut.</p>
    </div>
  )
}

/** Sekunder som "2 d 3 h", "1 h 5 min", "4 min 10 s". */
function duration(seconds: number) {
  const s = Math.max(0, Math.round(seconds))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (d) return `${d} d ${h} h`
  if (h) return `${h} h ${m} min`
  if (m) return `${m} min ${s % 60} s`
  return `${s} s`
}

const regionNames = new Intl.DisplayNames(['sv'], { type: 'region' })
function countryName(code: string) {
  if (!code) return 'Okänt'
  try {
    return regionNames.of(code) ?? code
  } catch {
    return code
  }
}

/** "Göteborg, Västra Götaland, SE" → landskoden sist blir landets namn. */
function placeName(place: string) {
  const parts = place.split(', ')
  const last = parts[parts.length - 1]
  if (/^[A-Z]{2}$/.test(last)) parts[parts.length - 1] = countryName(last)
  return parts.join(', ')
}

function suspectName(id: string) {
  return suspects.find((s) => s.id === id)?.name ?? id
}

function Tile({ value, label, sub }: { value: string; label: string; sub?: string }) {
  return (
    <div className="master-tile">
      <Stat value={value} label={label} />
      {sub && <span className="master-muted master-tile__sub">{sub}</span>}
    </div>
  )
}

/** Liggande staplar, en färg. Siffran står alltid bredvid stapeln. */
function Bars({ rows, unit }: { rows: { label: string; value: number }[]; unit?: string }) {
  if (rows.length === 0 || rows.every((r) => r.value === 0)) return <p className="master-muted">Inget än.</p>
  const max = Math.max(...rows.map((r) => r.value), 1)
  return (
    <ul className="master-bars">
      {rows.map((r) => (
        <li key={r.label} title={`${r.label}: ${n(r.value)}${unit ? ` ${unit}` : ''}`}>
          <span className="master-bars__label">{r.label}</span>
          <span className="master-bars__track">
            <span className="master-bars__fill" style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
          <span className="master-bars__value">{n(r.value)}</span>
        </li>
      ))}
    </ul>
  )
}

/** Stående staplar per dag med verktygstips vid hovring. */
function ActivityChart({
  days,
  metric,
  label,
}: {
  days: MasterDay[]
  metric: keyof Omit<MasterDay, 'day'>
  label: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const values = days.map((d) => d[metric])
  const max = Math.max(...values, 1)
  const total = values.reduce((a, b) => a + b, 0)
  const h = hover === null ? null : days[hover]
  return (
    <figure className="master-activity">
      <figcaption>
        <span>{label}</span>
        <span className="master-muted">{h ? `${formatDay(h.day)}: ${n(h[metric])}` : `${n(total)} totalt`}</span>
      </figcaption>
      <div
        className="master-activity__plot"
        role="img"
        aria-label={`${label} per dag, totalt ${total}`}
        onMouseLeave={() => setHover(null)}
      >
        {days.map((d, i) => (
          <span
            key={d.day}
            className={['master-activity__col', hover === i && 'is-hover'].filter(Boolean).join(' ')}
            onMouseEnter={() => setHover(i)}
            title={`${formatDay(d.day)}: ${d[metric]}`}
          >
            <span
              className="master-activity__bar"
              style={{ height: d[metric] ? `${Math.max(4, (d[metric] / max) * 100)}%` : 0 }}
            />
          </span>
        ))}
      </div>
      <div className="master-activity__axis master-muted">
        <span>{days.length ? formatDay(days[0].day) : ''}</span>
        <span>{days.length ? formatDay(days[days.length - 1].day) : ''}</span>
      </div>
    </figure>
  )
}

function formatDay(day: string) {
  const [, m, d] = day.split('-')
  return `${Number(d)}/${Number(m)}`
}
