// Delat mellan sidorna i ström H (gissa, bedöma, avslöja).
// Ligger här tills ström C:s komponenter finns; kan bytas mot dem senare.
import { useEffect, useRef } from 'react'
import type { Phase, PlayerPublic, Schemas } from '../../../api/client'

export type JudgingGuess = Schemas['JudgingGuess']
export type JudgingTarget = Schemas['JudgingTarget']
export type Reveal = Schemas['Reveal']
export type RevealEntry = Schemas['RevealEntry']
export type Score = Schemas['Score']
export type MyGuess = Schemas['MyGuess']
export type HostView = Schemas['HostView']

const colors: Record<string, string> = {
  red: '#ff4d5e',
  blue: '#3d7bff',
  green: '#2ecc71',
  yellow: '#ffd23f',
  orange: '#ff9f1c',
  purple: '#a259ff',
  pink: '#ff6fb5',
  cyan: '#2de2e6',
  white: '#f4f6ff',
  black: '#2b2f45',
  brown: '#a0673a',
  lime: '#b8f243',
}

const hats: Record<string, string> = {
  santa: '🎅',
  crown: '👑',
  cap: '🧢',
  tophat: '🎩',
  party: '🥳',
  wizard: '🧙',
  helmet: '⛑️',
}

/** Enkel rund rymdkadett: färgad cirkel, hatt ovanpå och emoji på bröstet. */
export function Avatar({ player, size = 48 }: { player: PlayerPublic; size?: number }) {
  const bg = colors[player.avatar.color] ?? player.avatar.color ?? '#3d7bff'
  const hat = player.avatar.hat ? hats[player.avatar.hat] : undefined
  return (
    <span
      className="h-avatar"
      style={{ width: size, height: size, background: bg, fontSize: size * 0.5 }}
      aria-hidden="true"
    >
      {hat && (
        <span className="h-avatar-hat" style={{ fontSize: size * 0.45 }}>
          {hat}
        </span>
      )}
      {player.avatar.emoji || player.name.slice(0, 1).toUpperCase()}
    </span>
  )
}

const timeFmt = new Intl.DateTimeFormat('sv-SE', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

/** "tis 15 dec. 18:42" */
export function formatTime(iso: string) {
  return timeFmt.format(new Date(iso))
}

/** Rätta gissningar i den ordning de skickades. Första får 3 poäng, andra 2, resten 1. */
export function correctOrder(guesses: JudgingGuess[]) {
  return guesses
    .filter((g) => g.correct === true)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export function pointsForPlace(place: number) {
  return place === 0 ? 3 : place === 1 ? 2 : 1
}

/** Topplistan: flest poäng först, vid lika poäng vinner tidigaste rätta gissning. */
export function sortScores(scores: Score[]) {
  return [...scores].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points
    const at = a.firstCorrectAt ?? '9999'
    const bt = b.firstCorrectAt ?? '9999'
    return at.localeCompare(bt)
  })
}

type Handlers = {
  phase?: (phase: Phase) => void
  reveal?: (index: number) => void
}

/** Lyssna på spelets SSE-händelser. Gör inget där EventSource saknas (t.ex. i tester). */
export function useGameEvents(code: string | undefined, handlers: Handlers) {
  const ref = useRef(handlers)
  ref.current = handlers
  useEffect(() => {
    if (!code || typeof EventSource === 'undefined') return
    const es = new EventSource(`/api/games/${code}/events`)
    const on = (name: keyof Handlers, key: 'phase' | 'index') => (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data)
        ;(ref.current[name] as ((v: unknown) => void) | undefined)?.(data[key])
      } catch {
        /* trasig händelse, ignorera */
      }
    }
    es.addEventListener('phase', on('phase', 'phase'))
    es.addEventListener('reveal', on('reveal', 'index'))
    return () => es.close()
  }, [code])
}

export const phaseText: Record<Phase, string> = {
  lobby: 'Spelet har inte börjat än.',
  active: 'Spelet pågår.',
  judging: 'Spelledaren bedömer gissningarna.',
  reveal: 'Avslöjandet pågår!',
  finished: 'Spelet är slut.',
}

/** Tider för avslöjandet. Tester sätter dem till 0. */
export const revealTiming = { drumMs: 2800, confettiMs: 7000 }

/** Kort trumvirvel med Web Audio. Tyst om webbläsaren inte tillåter ljud. */
export function playDrumroll(ms: number) {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx || ms <= 0) return
    const ctx = new Ctx()
    const len = Math.floor(ctx.sampleRate * 0.05)
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const ch = buf.getChannelData(0)
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3)
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 900
    filter.connect(ctx.destination)
    const hits = Math.floor(ms / 45)
    for (let i = 0; i < hits; i++) {
      const src = ctx.createBufferSource()
      src.buffer = buf
      const gain = ctx.createGain()
      gain.gain.value = 0.25 + 0.6 * (i / hits)
      src.connect(gain).connect(filter)
      src.start(ctx.currentTime + i * 0.045)
    }
    // Avslutande "krasch"
    const crash = ctx.createBufferSource()
    const clen = Math.floor(ctx.sampleRate * 0.9)
    const cbuf = ctx.createBuffer(1, clen, ctx.sampleRate)
    const cch = cbuf.getChannelData(0)
    for (let i = 0; i < clen; i++) cch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / clen, 2) * 0.6
    crash.buffer = cbuf
    crash.connect(ctx.destination)
    crash.start(ctx.currentTime + ms / 1000)
    setTimeout(() => ctx.close().catch(() => {}), ms + 1500)
  } catch {
    /* inget ljud, inget problem */
  }
}
