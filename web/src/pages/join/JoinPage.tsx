import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, ApiError, hostKey, type GamePublic, type Me, type Schemas } from '../../api/client'
import { routes } from '../../App'
import { Avatar, AvatarPicker, Notice, PinInput, PlayerChip, TextField, ThemeProvider, randomAvatar, type AvatarValue } from '../../components'
import { rememberGame } from '../start/kit/myGames'
import { copyText, localUrl } from '../start/kit/share'
import { phaseLabel } from '../start/kit/time'
import { Button, Card, ErrorText, Loading, Page, errorText } from '../start/kit/ui'

type Mode = 'join' | 'login'
const PIN_RE = /^[0-9]{4}$/

export default function JoinPage() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const [game, setGame] = useState<GamePublic | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('join')
  const [name, setName] = useState('')
  const [pin, setPin] = useState('')
  const [avatar, setAvatar] = useState<AvatarValue>(() => randomAvatar())
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [session, setSession] = useState<Schemas['SessionResponse'] | null>(null)
  const [copied, setCopied] = useState(false)
  const isHost = !!hostKey.get(code)

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const g = await api<GamePublic>(`/api/games/${code}`)
        if (!alive) return
        // Redan med i spelet på den här telefonen? Gå direkt till startsidan.
        try {
          await api<Me>(`/api/games/${code}/me`)
          if (alive) navigate(routes.home(code), { replace: true })
          return
        } catch {
          /* inte inloggad, visa formuläret */
        }
        setGame(g)
        setAvatar(randomAvatar(g.theme))
        const canJoin = g.phase === 'lobby' || g.phase === 'active'
        if (!canJoin || g.players.length >= g.maxPlayers) setMode('login')
      } catch (e) {
        if (!alive) return
        setLoadError(e instanceof ApiError && e.status === 404 ? `Hittar inget spel med koden ${code}.` : errorText(e))
      }
    })()
    return () => {
      alive = false
    }
  }, [code, navigate])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!name.trim()) return setError('Skriv ditt namn.')
    if (!PIN_RE.test(pin)) return setError('PIN-koden ska vara 4 siffror.')
    setBusy(true)
    try {
      let res: Schemas['SessionResponse']
      if (mode === 'join') {
        const body: Schemas['JoinRequest'] = { name: name.trim(), avatar, pin }
        const key = hostKey.get(code)
        if (key) body.hostKey = key
        res = await api(`/api/games/${code}/players`, { body })
      } else {
        res = await api(`/api/games/${code}/login`, { body: { name: name.trim(), pin } })
      }
      rememberGame({ code, name: game?.name ?? code })
      if (mode === 'join') setSession(res)
      else navigate(routes.home(code), { replace: true })
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  if (loadError)
    return (
      <Page>
        <h1>🛰️ Hoppsan</h1>
        <ErrorText error={loadError} />
        <Button variant="secondary" onClick={() => navigate(routes.start())}>
          ⬅️ Till start
        </Button>
      </Page>
    )
  if (!game) return <Loading />

  if (session) {
    const url = localUrl(session.personalUrl)
    return (
      <Page>
        <h1>🎉 Du är med!</h1>
        <div className="g-center">
          <Avatar avatar={session.me.player.avatar} size={120} name={session.me.player.name} bob />
        </div>
        <Card title="🔑 Spara din hemliga länk">
          <p className="g-muted">
            Med länken kommer du tillbaka till spelet, även från en annan telefon. Visa den inte för någon! Du kan också logga in med ditt namn och din PIN-kod.
          </p>
          <Button
            variant="secondary"
            onClick={async () => setCopied(await copyText(url))}
          >
            {copied ? '✅ Kopierad!' : '📋 Kopiera min länk'}
          </Button>
        </Card>
        <Button onClick={() => navigate(routes.home(code), { replace: true })}>Till mitt uppdrag ➡️</Button>
      </Page>
    )
  }

  const full = game.players.length >= game.maxPlayers
  const closed = game.phase !== 'lobby' && game.phase !== 'active'

  return (
    <ThemeProvider theme={game.theme}>
      <Page>
        <h1>{game.name}</h1>
        <p className="g-lead">
          Spelkod <strong>{game.code}</strong> · {phaseLabel[game.phase]} · {game.players.length} av {game.maxPlayers} med
        </p>

        {game.players.length > 0 && (
          <div className="g-chips" aria-label="Deltagare">
            {game.players.map((p) => (
              <PlayerChip key={p.id} name={p.name} avatar={p.avatar} size={44} />
            ))}
          </div>
        )}

        {(full || closed) && mode === 'login' && (
          <Notice>{closed ? 'Spelet går inte att gå med i längre.' : 'Spelet är fullt (10 deltagare).'} Har du redan varit med kan du logga in.</Notice>
        )}

        <form onSubmit={submit} className="g-form">
          {mode === 'join' && isHost && <Notice icon="🎛️">Du är spelledare och går med som deltagare. Du ser ändå inte någon annans uppdrag.</Notice>}
          <Card title={mode === 'join' ? '🧑‍🚀 Vem är du?' : '🔑 Logga in igen'}>
            <TextField label="Ditt namn" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} autoComplete="nickname" />
            <PinInput label={mode === 'join' ? 'Hitta på en PIN-kod (4 siffror)' : 'Din PIN-kod'} value={pin} onChange={setPin} />
          </Card>

          {mode === 'join' && (
            <Card title="🎨 Gör din figur">
              <AvatarPicker value={avatar} onChange={setAvatar} theme={game.theme} takenColors={game.players.map((p) => p.avatar.color)} />
            </Card>
          )}

          <ErrorText error={error} />
          <Button type="submit" disabled={busy}>
            {busy ? '🛰️ Vänta …' : mode === 'join' ? '🚀 Gå med' : '🔑 Logga in'}
          </Button>
        </form>

        {!full && !closed && (
          <Button
            variant="secondary"
            onClick={() => {
              setMode(mode === 'join' ? 'login' : 'join')
              setError(null)
            }}
          >
            {mode === 'join' ? 'Jag är redan med (ny telefon)' : 'Jag är ny, gå med'}
          </Button>
        )}
      </Page>
    </ThemeProvider>
  )
}
