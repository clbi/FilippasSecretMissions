// Spelledarvyn: bjuda in, följa status och styra faserna. Visar aldrig någons uppdrag eller gissningar.
import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { api, ApiError, hostKey, type Me, type Schemas } from '../../api/client'
import { routes } from '../../App'
import { Avatar, Notice, ThemeProvider } from '../../components'
import { rememberGame } from '../start/kit/myGames'
import { QrCode } from '../start/kit/QrCode'
import { canShare, copyText, inviteText, smsHref } from '../start/kit/share'
import { useGameEvents } from '../start/kit/useGameEvents'
import { formatDate, levelLabel, phaseLabel } from '../start/kit/time'
import { anchorButtonClass, Button, Card, ErrorText, LinkButton, Loading, Page, errorText } from '../start/kit/ui'
import { MissionsCard } from './MissionsCard'

type HostView = Schemas['HostView']
const MIN_PLAYERS = 3

export default function HostPage() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const justCreated = !!(location.state as { justCreated?: boolean } | null)?.justCreated
  const [hasKey, setHasKey] = useState(() => {
    const fromHash = window.location.hash.slice(1)
    if (fromHash) hostKey.set(code, fromHash)
    return !!hostKey.get(code)
  })
  const [view, setView] = useState<HostView | null>(null)
  const [amPlayer, setAmPlayer] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // Ta bort nyckeln ur adressfältet så att den inte delas av misstag.
    if (window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname)
  }, [])

  const load = useCallback(async () => {
    try {
      const v = await api<HostView>(`/api/host/${code}`, { hostCode: code })
      setView(v)
      setError(null)
      rememberGame({ code, name: v.game.name, host: true })
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        hostKey.clear(code)
        setHasKey(false)
        return
      }
      setError(errorText(e))
    }
    api<Me>(`/api/games/${code}/me`)
      .then(() => setAmPlayer(true))
      .catch(() => setAmPlayer(false))
  }, [code])

  useEffect(() => {
    if (hasKey) load()
  }, [hasKey, load])
  useGameEvents(hasKey ? code : undefined, () => load())

  if (!hasKey)
    return (
      <Page>
        <h1>🎛️ Spelledare</h1>
        <Notice tone="warning">Du behöver spelledarlänken för att styra spelet {code}. Öppna länken du sparade när spelet skapades.</Notice>
        <Button variant="secondary" onClick={() => navigate(routes.start())}>
          ⬅️ Till start
        </Button>
      </Page>
    )
  if (!view) return error ? <Page><ErrorText error={error} /></Page> : <Loading />

  const { game, players } = view
  const joinUrl = `${window.location.origin}${routes.join(code)}`
  const hostUrl = `${window.location.origin}${routes.host(code)}#${hostKey.get(code) ?? ''}`
  const seen = players.filter((p) => p.hasSeenMission).length

  async function act(path: string) {
    try {
      await api(`/api/host/${code}/${path}`, { method: 'POST', hostCode: code })
      await load()
    } catch (e) {
      setError(errorText(e))
    }
  }

  return (
    <ThemeProvider theme={game.theme}>
    <Page>
      <h1>🎛️ {game.name}</h1>
      <p className="g-lead">
        {phaseLabel[game.phase]} · {levelLabel[game.difficulty]} · slutar {formatDate(game.endsAt)}
      </p>

      {justCreated && <SaveHostLink url={hostUrl} />}
      <ErrorText error={error} />

      {(game.phase === 'lobby' || game.phase === 'active') && <InviteCard gameName={game.name} code={code} url={joinUrl} />}

      {amPlayer === false && (game.phase === 'lobby' || game.phase === 'active') && (
        <Card title="🧑‍🚀 Vill du spela med?">
          <p className="g-muted">Du kan vara med som deltagare. Du ser ändå aldrig de andras uppdrag.</p>
          <LinkButton to={routes.join(code)} variant="secondary">
            Gå med i spelet
          </LinkButton>
        </Card>
      )}
      {amPlayer && (
        <LinkButton to={routes.home(code)} variant="secondary">
          🤫 Till mitt eget uppdrag
        </LinkButton>
      )}

      <Card title={`👥 Deltagare (${players.length} av ${game.maxPlayers})`}>
        {game.phase !== 'lobby' && (
          <p className="g-muted">
            👀 {seen} av {players.length} har tittat på sitt uppdrag.
          </p>
        )}
        {players.length === 0 && <p className="g-muted">Ingen har gått med än. Dela länken!</p>}
        <ul className="g-players">
          {players.map((p) => (
            <li key={p.id} className="g-player">
              <Avatar avatar={p.avatar} size={40} />
              {p.name}
              {game.phase !== 'lobby' && (
                <span className="g-meta">
                  {p.hasSeenMission ? '👀 har tittat' : '🙈 inte tittat'}
                  <br />
                  🕵️ {p.guessesMade} {p.guessesMade === 1 ? 'gissning' : 'gissningar'}
                </span>
              )}
            </li>
          ))}
        </ul>
      </Card>

      {game.phase === 'lobby' && (
        <>
          <MissionsCard code={code} excludedCount={view.excludedCount} customCount={view.customMissionCount} onChanged={load} />
          <Card title="🚀 Starta">
            {players.length < MIN_PLAYERS ? (
              <p className="g-muted">Minst {MIN_PLAYERS} deltagare behövs. Det fattas {MIN_PLAYERS - players.length}.</p>
            ) : (
              <p className="g-muted">När du startar får alla ett hemligt uppdrag. Den som går med senare får ett direkt.</p>
            )}
            <ConfirmButton disabled={players.length < MIN_PLAYERS} onConfirm={() => act('start')} label="🚀 Starta spelet" confirmLabel="Säker? Tryck igen för att starta" />
          </Card>
        </>
      )}

      {game.phase === 'active' && (
        <Card title="⏹️ Stäng gissningen">
          <p className="g-muted">Gissningen stänger av sig själv {formatDate(game.endsAt)}, eller när alla gissat på alla. Du kan också stänga den nu.</p>
          <ConfirmButton variant="danger" onConfirm={() => act('close-guessing')} label="Stäng gissningen nu" confirmLabel="Säker? Ingen kan gissa mer efter det" />
        </Card>
      )}

      {game.phase === 'judging' && <LinkButton to={routes.judge(code)}>⚖️ Bedöm gissningarna</LinkButton>}
      {(game.phase === 'reveal' || game.phase === 'finished') && <LinkButton to={routes.reveal(code)}>{game.phase === 'reveal' ? '🥁 Till avslöjandet' : '🏆 Topplistan'}</LinkButton>}
    </Page>
    </ThemeProvider>
  )
}

function SaveHostLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Card title="🔑 Spara spelledarlänken">
      <p className="g-muted">Med den här länken styr du spelet, även från en annan telefon eller dator. Dela den inte med deltagarna!</p>
      <Button variant="secondary" onClick={async () => setCopied(await copyText(url))}>
        {copied ? '✅ Kopierad!' : '📋 Kopiera spelledarlänken'}
      </Button>
    </Card>
  )
}

function InviteCard({ gameName, code, url }: { gameName: string; code: string; url: string }) {
  const [copied, setCopied] = useState(false)
  const [showQr, setShowQr] = useState(false)
  const text = inviteText(gameName, url)
  return (
    <Card title="📨 Bjud in">
      <p className="g-muted g-center">Spelkod</p>
      <p className="g-big-code">{code}</p>
      {canShare() && (
        <Button onClick={() => navigator.share({ title: gameName, text, url }).catch(() => {})}>📤 Dela inbjudan</Button>
      )}
      <div className="g-row">
        <a className={anchorButtonClass()} href={smsHref(text)}>
          💬 SMS
        </a>
        <Button variant="secondary" onClick={async () => setCopied(await copyText(url))}>
          {copied ? '✅ Kopierad' : '📋 Kopiera länk'}
        </Button>
      </div>
      <Button variant="secondary" onClick={() => setShowQr(!showQr)} aria-expanded={showQr}>
        {showQr ? 'Dölj QR-kod' : '🔳 Visa QR-kod'}
      </Button>
      {showQr && <QrCode text={url} />}
    </Card>
  )
}

function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  disabled,
  variant = 'primary',
}: {
  label: string
  confirmLabel: string
  onConfirm: () => Promise<void> | void
  disabled?: boolean
  variant?: 'primary' | 'danger'
}) {
  const [armed, setArmed] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 5000)
    return () => clearTimeout(t)
  }, [armed])
  return (
    <Button
      variant={armed ? 'danger' : variant}
      disabled={disabled || busy}
      onClick={async () => {
        if (!armed) return setArmed(true)
        setBusy(true)
        await onConfirm()
        setBusy(false)
        setArmed(false)
      }}
    >
      {armed ? confirmLabel : label}
    </Button>
  )
}
