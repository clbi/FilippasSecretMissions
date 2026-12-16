// Alla rutter. Varje sida ägs av en arbetsström (se docs/arbetsstrommar.md).
import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { SkullButton } from './mordgata/SkullButton'

const StartPage = lazy(() => import('./pages/start/StartPage'))
const CreatePage = lazy(() => import('./pages/create/CreatePage'))
const JoinPage = lazy(() => import('./pages/join/JoinPage'))
const PersonalLinkPage = lazy(() => import('./pages/personal-link/PersonalLinkPage'))
const HomePage = lazy(() => import('./pages/home/HomePage'))
const HostPage = lazy(() => import('./pages/host/HostPage'))
const GuessPage = lazy(() => import('./pages/guess/GuessPage'))
const JudgePage = lazy(() => import('./pages/judge/JudgePage'))
const RevealPage = lazy(() => import('./pages/reveal/RevealPage'))
const DemoPage = lazy(() => import('./components/DemoPage'))
const MysteryPage = lazy(() => import('./mordgata/MysteryPage'))
const MasterPage = lazy(() => import('./pages/master/MasterPage'))

export const routes = {
  start: () => '/',
  create: () => '/ny',
  join: (code: string) => `/g/${code}`,
  personalLink: (code: string) => `/p/${code}`,
  home: (code: string) => `/spel/${code}`,
  guess: (code: string) => `/spel/${code}/gissa`,
  reveal: (code: string) => `/spel/${code}/avslojande`,
  host: (code: string) => `/h/${code}`,
  judge: (code: string) => `/h/${code}/bedom`,
  demo: () => '/demo',
  mystery: () => '/mordgata',
  master: () => '/master',
}

export default function App() {
  return (
    <BrowserRouter>
      <SkullButton />
      <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<StartPage />} />
          <Route path="/ny" element={<CreatePage />} />
          <Route path="/g/:code" element={<JoinPage />} />
          <Route path="/p/:code" element={<PersonalLinkPage />} />
          <Route path="/spel/:code" element={<HomePage />} />
          <Route path="/spel/:code/gissa" element={<GuessPage />} />
          <Route path="/spel/:code/avslojande" element={<RevealPage />} />
          <Route path="/h/:code" element={<HostPage />} />
          <Route path="/h/:code/bedom" element={<JudgePage />} />
          <Route path="/demo" element={<DemoPage />} />
          <Route path="/mordgata" element={<MysteryPage />} />
          <Route path="/master" element={<MasterPage />} />
          <Route path="*" element={<StartPage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
