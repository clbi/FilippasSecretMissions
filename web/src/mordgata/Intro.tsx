import { useEffect, useState } from 'react'
import { Skull } from './Skull'
import './intro.css'

const LETTER =
  'Vi har kört fast. Tjugo personer hade skäl att vilja se Henrik Lindqvist död. Vi behöver ett par nya ögon.'

// Hur länge varje scen visas (ms).
const SCENES = [3200, 5200, 5200, 9500, 4800, 7200, 3800]

/** Det animerade introt. Anropar onDone när det är slut eller när man hoppar över. */
export function Intro({ onDone }: { onDone: () => void }) {
  const [scene, setScene] = useState(0)

  useEffect(() => {
    if (scene >= SCENES.length) {
      onDone()
      return
    }
    const t = setTimeout(() => setScene((s) => s + 1), SCENES[scene])
    return () => clearTimeout(t)
  }, [scene, onDone])

  return (
    <div className="mg-intro" data-scene={scene}>
      <div className="mg-rain" aria-hidden="true" />
      {scene === 0 && <SkullScene />}
      {scene === 1 && <HarborScene />}
      {scene === 2 && <FoundScene />}
      {scene === 3 && <LetterScene />}
      {scene === 4 && <EvidenceScene />}
      {scene === 5 && <RulesScene />}
      {scene === 6 && <UnlockScene />}
      <button type="button" className="mg-intro__skip" onClick={onDone}>
        Hoppa över ›
      </button>
    </div>
  )
}

function SkullScene() {
  return (
    <div className="mg-scene mg-scene--skull">
      <div className="mg-flash" aria-hidden="true" />
      <div className="mg-skull-grow">
        <Skull size={220} glow />
      </div>
    </div>
  )
}

function HarborScene() {
  return (
    <div className="mg-scene mg-scene--harbor">
      <div className="mg-beam" aria-hidden="true" />
      <svg className="mg-harbor" viewBox="0 0 400 220" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <rect x="318" y="70" width="18" height="110" fill="#0a0d14" />
        <polygon points="314,70 340,70 334,52 320,52" fill="#0a0d14" />
        <circle cx="327" cy="62" r="5" fill="#ffe9a8" className="mg-lamp" />
        <g className="mg-sway">
          <line x1="60" y1="60" x2="60" y2="175" stroke="#0a0d14" strokeWidth="3" />
          <path d="M40 175h50l-8 14H48z" fill="#0a0d14" />
        </g>
        <g className="mg-sway mg-sway--slow">
          <line x1="140" y1="40" x2="140" y2="178" stroke="#0a0d14" strokeWidth="3" />
          <path d="M112 178h62l-10 14h-42z" fill="#0a0d14" />
        </g>
        <g className="mg-sway">
          <line x1="210" y1="75" x2="210" y2="180" stroke="#0a0d14" strokeWidth="3" />
          <path d="M192 180h44l-7 12h-30z" fill="#0a0d14" />
        </g>
        <rect x="0" y="186" width="400" height="40" fill="#05070c" />
      </svg>
      <p className="mg-caption mg-fade-in">
        <span className="mg-caption__big">EKHAMN</span>
        Luciamorgonen, 13 december. 07.10
      </p>
    </div>
  )
}

function FoundScene() {
  return (
    <div className="mg-scene mg-scene--found">
      <div className="mg-sirens" aria-hidden="true" />
      <div className="mg-tape mg-tape--a" aria-hidden="true">
        AVSPÄRRAT · POLIS · AVSPÄRRAT · POLIS · AVSPÄRRAT · POLIS · AVSPÄRRAT · POLIS ·
      </div>
      <div className="mg-tape mg-tape--b" aria-hidden="true">
        POLIS · AVSPÄRRAT · POLIS · AVSPÄRRAT · POLIS · AVSPÄRRAT · POLIS · AVSPÄRRAT ·
      </div>
      <p className="mg-caption mg-fade-in mg-delay">
        En varvsarbetare hittar sin chef
        <br />
        flytande vid bryggan.
      </p>
    </div>
  )
}

function LetterScene() {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (n >= LETTER.length) return
    const t = setTimeout(() => setN((x) => x + 1), 55)
    return () => clearTimeout(t)
  }, [n])
  return (
    <div className="mg-scene mg-scene--letter">
      <div className="mg-letter">
        <p className="mg-letter__head">POLISMYNDIGHETEN · REGION VÄST</p>
        <p className="mg-letter__head">Ärende 5000-K1213-26 · SEKRETESS</p>
        <p className="mg-letter__body">
          {LETTER.slice(0, n)}
          <span className="mg-cursor">▌</span>
        </p>
        {n >= LETTER.length && <p className="mg-letter__sign mg-fade-in">Kriminalinspektör Nadia Rahimi</p>}
      </div>
    </div>
  )
}

function EvidenceScene() {
  return (
    <div className="mg-scene mg-scene--evidence">
      <div className="mg-bag">
        <div className="mg-bag__label">BEVIS 14/26</div>
        <div className="mg-mini-phone">
          <div className="mg-crack" />
        </div>
      </div>
      <p className="mg-caption mg-fade-in mg-delay">
        Offrets telefon.
        <br />
        Teknikerna har låst upp den.
      </p>
    </div>
  )
}

function RulesScene() {
  return (
    <div className="mg-scene mg-scene--rules">
      <p className="mg-neon" style={{ animationDelay: '0.2s' }}>
        Hitta ledtrådarna.
      </p>
      <p className="mg-neon" style={{ animationDelay: '1.8s' }}>
        Anklaga en person per dag.
      </p>
      <p className="mg-neon" style={{ animationDelay: '3.4s' }}>
        Tjugo misstänkta.
      </p>
      <p className="mg-neon mg-neon--red" style={{ animationDelay: '5s' }}>
        Bara en är skyldig.
      </p>
    </div>
  )
}

function UnlockScene() {
  return (
    <div className="mg-scene mg-scene--unlock">
      <div className="mg-zoom-phone">
        <div className="mg-fingerprint" aria-hidden="true">
          <svg viewBox="0 0 48 48" width="64" height="64">
            <g fill="none" stroke="#3ef0c8" strokeWidth="2" strokeLinecap="round">
              <path d="M14 20a10 10 0 0 1 20 0v6" />
              <path d="M10 26v-6a14 14 0 0 1 28 0v10" />
              <path d="M18 34v-14a6 6 0 0 1 12 0v12" />
              <path d="M24 22v16" />
              <path d="M34 32v4" />
            </g>
          </svg>
          <div className="mg-scanline" />
        </div>
      </div>
    </div>
  )
}
