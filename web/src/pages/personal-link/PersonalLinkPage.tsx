// /p/KOD#<token>: byter den personliga länkens token mot en cookie och går vidare.
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, type GamePublic, type Schemas } from '../../api/client'
import { routes } from '../../App'
import { rememberGame } from '../start/kit/myGames'
import { Button, ErrorText, Loading, Page, errorText } from '../start/kit/ui'

export default function PersonalLinkPage() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [token] = useState(() => window.location.hash.slice(1))
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    // Ta bort token ur adressfältet så att den inte delas av misstag.
    window.history.replaceState(null, '', window.location.pathname)
    if (!token) {
      navigate(routes.join(code), { replace: true })
      return
    }
    ;(async () => {
      try {
        await api<Schemas['SessionResponse']>(`/api/games/${code}/session`, { body: { token } })
        const g = await api<GamePublic>(`/api/games/${code}`).catch(() => null)
        rememberGame({ code, name: g?.name ?? code })
        navigate(routes.home(code), { replace: true })
      } catch (e) {
        setError(errorText(e))
      }
    })()
  }, [code, navigate, token])

  if (!error) return <Loading />
  return (
    <Page>
      <h1>🔑 Länken fungerade inte</h1>
      <ErrorText error={error} />
      <Button onClick={() => navigate(routes.join(code))}>Logga in med namn och PIN</Button>
    </Page>
  )
}
