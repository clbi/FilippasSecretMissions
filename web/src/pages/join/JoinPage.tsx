import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, ApiError, hostKey, type GamePublic, type Me, type Schemas } from '../../api/client'
import { routes } from '../../App'
import { avatarColors, avatarEmojis, avatarHats, type Avatar } from '../start/kit/avatar'
import { AvatarFigure } from '../start/kit/AvatarFigure'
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
  const [avatar, setAvatar] = useState<Avatar>({ color: 'blue', hat: 'none', emoji: '⭐' })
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
        <div style={{ alignSelf: 'center' }}>
          <AvatarFigure avatar={session.me.player.avatar} size={120} title={session.me.player.name} />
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
    <Page>
      <h1>{game.name}</h1>
      <p className="g-lead">
        Spelkod <strong>{game.code}</strong> · {phaseLabel[game.phase]} · {game.players.length} av {game.maxPlayers} med
      </p>

      {game.players.length > 0 && (
        <div className="g-row" style={{ justifyContent: 'center' }} aria-label="Deltagare">
          {game.players.map((p) => (
            <div key={p.id} className="g-stat" style={{ flex: '0 0 auto' }}>
              <AvatarFigure avatar={p.avatar} size={44} title={p.name} />
              <small>{p.name}</small>
            </div>
          ))}
        </div>
      )}

      {(full || closed) && mode === 'login' && (
        <p className="g-note">{closed ? 'Spelet går inte att gå med i längre.' : 'Spelet är fullt (10 deltagare).'} Har du redan varit med kan du logga in.</p>
      )}

      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {mode === 'join' && isHost && <p className="g-note">🎛️ Du är spelledare och går med som deltagare. Du ser ändå inte någon annans uppdrag.</p>}
        <Card title={mode === 'join' ? '🧑‍🚀 Vem är du?' : '🔑 Logga in igen'}>
          <label className="g-field">
            Ditt namn
            <input className="g-input" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} autoComplete="nickname" />
          </label>
          <label className="g-field">
            PIN-kod <small>{mode === 'join' ? '4 siffror som du hittar på och kommer ihåg' : 'Din PIN-kod med 4 siffror'}</small>
            <input
              className="g-input g-pin-input"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            />
          </label>
        </Card>

        {mode === 'join' && (
          <Card title="🎨 Gör din figur">
            <div style={{ alignSelf: 'center' }}>
              <AvatarFigure avatar={avatar} size={120} title={name || 'Din figur'} />
            </div>
            <div className="g-choices" role="group" aria-label="Färg">
              {avatarColors.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="g-choice"
                  aria-label={c.label}
                  aria-pressed={avatar.color === c.id}
                  style={{ background: c.hex }}
                  onClick={() => setAvatar({ ...avatar, color: c.id })}
                />
              ))}
            </div>
            <div className="g-choices" role="group" aria-label="Hatt">
              {avatarHats.map((h) => (
                <button key={h.id} type="button" className="g-choice" aria-label={h.label} aria-pressed={(avatar.hat ?? 'none') === h.id} onClick={() => setAvatar({ ...avatar, hat: h.id })}>
                  {h.icon}
                </button>
              ))}
            </div>
            <div className="g-choices" role="group" aria-label="Märke">
              {avatarEmojis.map((em) => (
                <button key={em || 'ingen'} type="button" className="g-choice" aria-label={em || 'Inget märke'} aria-pressed={(avatar.emoji ?? '') === em} onClick={() => setAvatar({ ...avatar, emoji: em })}>
                  {em || '–'}
                </button>
              ))}
            </div>
          </Card>
        )}

        <ErrorText error={error} />
        <Button type="submit" disabled={busy}>
          {busy ? '🛰️ Vänta …' : mode === 'join' ? '🚀 Gå med' : '🔑 Logga in'}
        </Button>
      </form>

      {!full && !closed && (
        <Button variant="secondary" onClick={() => { setMode(mode === 'join' ? 'login' : 'join'); setError(null) }}>
          {mode === 'join' ? 'Jag är redan med (ny telefon)' : 'Jag är ny, gå med'}
        </Button>
      )}
    </Page>
  )
}
