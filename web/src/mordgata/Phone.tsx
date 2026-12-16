import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react'
import { useNavigate } from 'react-router-dom'
import { mysteryApi } from './api'
import { CalendarApp, GateApp, HealthApp, NotesApp, PayApp, PhotosApp, SettingsApp } from './apps/SmallApps'
import './phone.css'

const PhoneApp = lazy(() => import('./apps/PhoneApp'))
const MessagesApp = lazy(() => import('./apps/MessagesApp'))
const FeedApp = lazy(() => import('./apps/FeedApp'))
const MailApp = lazy(() => import('./apps/MailApp'))
const MapsApp = lazy(() => import('./apps/MapsApp'))
const FindApp = lazy(() => import('./apps/FindApp'))
const CaseApp = lazy(() => import('./apps/CaseApp'))

type AppDef = {
  id: string
  name: string
  icon: string
  bg: string
  badge?: number
  Component: ComponentType<{ onClose: () => void }>
}

const apps: AppDef[] = [
  { id: 'phone', name: 'Telefon', icon: '📞', bg: 'linear-gradient(#5fe08a,#25a955)', badge: 3, Component: PhoneApp },
  { id: 'messages', name: 'Meddelanden', icon: '💬', bg: 'linear-gradient(#6cc4ff,#2b83e0)', badge: 7, Component: MessagesApp },
  { id: 'feed', name: 'Vänboken', icon: '👥', bg: 'linear-gradient(#7d93ff,#3a4fc0)', Component: FeedApp },
  { id: 'mail', name: 'Mejl', icon: '✉️', bg: 'linear-gradient(#ff8a7a,#d9473a)', badge: 2, Component: MailApp },
  { id: 'maps', name: 'Kartor', icon: '🗺️', bg: 'linear-gradient(#8fe0b0,#2f9e6e)', Component: MapsApp },
  { id: 'find', name: 'Hitta', icon: '📍', bg: 'linear-gradient(#7ee6da,#2a9e92)', Component: FindApp },
  { id: 'photos', name: 'Bilder', icon: '🌄', bg: 'linear-gradient(#ffd27a,#e08a20)', Component: PhotosApp },
  { id: 'calendar', name: 'Kalender', icon: '📅', bg: 'linear-gradient(#fff,#e6e6e6)', Component: CalendarApp },
  { id: 'notes', name: 'Anteckningar', icon: '📝', bg: 'linear-gradient(#ffeaa0,#e8c547)', Component: NotesApp },
  { id: 'health', name: 'Hälsa', icon: '❤️', bg: 'linear-gradient(#fff,#f2dbe4)', Component: HealthApp },
  { id: 'gate', name: 'Varvsgrind', icon: '🚧', bg: 'linear-gradient(#ffb066,#e0661a)', Component: GateApp },
  { id: 'pay', name: 'Snabbis', icon: '💸', bg: 'linear-gradient(#b49cff,#6a45d0)', Component: PayApp },
  { id: 'settings', name: 'Inställningar', icon: '⚙️', bg: 'linear-gradient(#b8bec8,#6c727c)', Component: () => null },
  { id: 'case', name: 'Utredningen', icon: '🗂️', bg: 'linear-gradient(#ff5a5a,#8a0f1a)', Component: CaseApp },
]

/** Offrets telefon: låsskärm, hemskärm och apparna. */
export function Phone({ onReplayIntro }: { onReplayIntro: () => void }) {
  const [locked, setLocked] = useState(true)
  const [open, setOpen] = useState<string | null>(() => sessionStorage.getItem('fsm.mordgata.app'))
  const navigate = useNavigate()

  // Klockan för lösningstiden startar första gången telefonen öppnas.
  useEffect(() => {
    mysteryApi.start().catch(() => {})
  }, [])

  // Hjärtslag varje minut medan telefonen syns, för statistiken över speltid.
  useEffect(() => {
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') mysteryApi.ping().catch(() => {})
    }, 60_000)
    return () => window.clearInterval(t)
  }, [])

  useEffect(() => {
    if (open) sessionStorage.setItem('fsm.mordgata.app', open)
    else sessionStorage.removeItem('fsm.mordgata.app')
  }, [open])

  const app = apps.find((a) => a.id === open)
  const close = () => setOpen(null)

  return (
    <div className="mg-stage">
      <button type="button" className="mg-exit" onClick={() => navigate('/')} aria-label="Lämna mordgåtan">
        ✕ Lämna
      </button>
      <div className="mg-phone">
        <StatusBar dark={!!app} />
        {locked && !open ? (
          <LockScreen onUnlock={() => setLocked(false)} />
        ) : app ? (
          <Suspense fallback={<div className="mg-app" />}>
            {app.id === 'settings' ? (
              <SettingsApp onClose={close} onReplayIntro={onReplayIntro} />
            ) : (
              <app.Component onClose={close} />
            )}
          </Suspense>
        ) : (
          <HomeScreen onOpen={setOpen} onExit={() => navigate('/')} />
        )}
        <div className="mg-homebar" aria-hidden="true" />
      </div>
    </div>
  )
}

function StatusBar({ dark }: { dark: boolean }) {
  return (
    <div className={`mg-status${dark ? ' is-dark' : ''}`} aria-hidden="true">
      <span>08.14</span>
      <span className="mg-notch" />
      <span>▂▄▆ 4G 31% 🔋</span>
    </div>
  )
}

function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  return (
    <div className="mg-lock">
      <p className="mg-lock__date">söndag 13 december</p>
      <p className="mg-lock__time">08.14</p>
      <ul className="mg-notifs">
        <li>
          <strong>❤️ Hälsa · i går 23.38</strong>
          Hårt fall upptäckt. Nödsamtal avbrutet.
        </li>
        <li>
          <strong>📞 Telefon</strong>3 missade samtal
        </li>
        <li>
          <strong>💬 Maria Sundberg · 00.30</strong>
          Jag får ingen ro. Svara när du ser detta.
        </li>
        <li>
          <strong>💬 Lennart Bilverkstad · 00.05</strong>
          Han somnade på soffan halv elva...
        </li>
        <li>
          <strong>💬 Tomas Berg · i går 23.46</strong>
          Imorgon. Du och jag.
        </li>
      </ul>
      <button type="button" className="mg-unlock" onClick={onUnlock}>
        Tryck för att låsa upp
      </button>
    </div>
  )
}

function HomeScreen({ onOpen, onExit }: { onOpen: (id: string) => void; onExit: () => void }) {
  return (
    <div className="mg-home">
      <div className="mg-widget">
        <strong>Ekhamn</strong>
        <span>🌧️ 3° · regn</span>
      </div>
      <ul className="mg-grid">
        {apps.map((a) => (
          <li key={a.id}>
            <button type="button" className="mg-icon" onClick={() => onOpen(a.id)}>
              <span className="mg-icon__tile" style={{ background: a.bg }}>
                <span aria-hidden="true">{a.icon}</span>
                {a.badge && <span className="mg-badge">{a.badge}</span>}
              </span>
              <span className="mg-icon__name">{a.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="mg-home__exit" onClick={onExit}>
        ✕ Lämna mordgåtan
      </button>
    </div>
  )
}
