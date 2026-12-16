import { useState } from 'react'
import {
  calendar,
  cameraNote,
  cameras,
  gateLog,
  healthEvents,
  healthProfile,
  notes,
  payments,
  photos,
  pulse,
  screenTime,
} from '../content/device'
import type { Note, Photo } from '../content/types'
import { byNewest, kr, longDay, stamp, time } from '../format'
import { AppShell, PictureCard, Tab } from '../ui'

type Props = { onClose: () => void }

export function PhotosApp({ onClose }: Props) {
  const [open, setOpen] = useState<Photo | null>(null)
  const list = [...photos].sort(byNewest)
  if (open) {
    return (
      <AppShell title="" onBack={() => setOpen(null)} backLabel="Bilder" tint="#e0a030">
        <PictureCard picture={open} />
        <dl className="mg-fields mg-pad">
          <dt>tagen</dt>
          <dd>
            {longDay(open.at)} {time(open.at)}
          </dd>
          {open.place && (
            <>
              <dt>plats</dt>
              <dd>📍 {open.place}</dd>
            </>
          )}
        </dl>
      </AppShell>
    )
  }
  return (
    <AppShell title="Bilder" onBack={onClose} tint="#e0a030">
      <div className="mg-photo-grid">
        {list.map((p) => (
          <button key={p.id} type="button" className="mg-photo-thumb" onClick={() => setOpen(p)} aria-label={`Bild ${stamp(p.at)}`}>
            <PictureCard picture={p} compact />
          </button>
        ))}
      </div>
    </AppShell>
  )
}

export function CalendarApp({ onClose }: Props) {
  let last = ''
  return (
    <AppShell title="Kalender" onBack={onClose} tint="#d9534f">
      <ul className="mg-list">
        {calendar.map((e) => {
          const d = e.at.slice(0, 10)
          const sep = d !== last
          last = d
          return (
            <li key={e.at}>
              {sep && <p className="mg-section">{longDay(e.at)}</p>}
              <div className="mg-row">
                <span className="mg-time">{time(e.at)}</span>
                <span className="mg-row__main">
                  <strong>{e.title}</strong>
                  {e.place && <small className="mg-muted">📍 {e.place}</small>}
                  {e.note && <small className="mg-muted">{e.note}</small>}
                </span>
              </div>
            </li>
          )
        })}
      </ul>
    </AppShell>
  )
}

export function NotesApp({ onClose }: Props) {
  const [open, setOpen] = useState<Note | null>(null)
  if (open) {
    return (
      <AppShell title="" onBack={() => setOpen(null)} backLabel="Anteckningar" tint="#b8860b">
        <article className="mg-note">
          <h3>{open.title}</h3>
          <p className="mg-muted mg-small">Senast ändrad {stamp(open.at)}</p>
          <div className="mg-mail__body">{open.body}</div>
        </article>
      </AppShell>
    )
  }
  return (
    <AppShell title="Anteckningar" onBack={onClose} tint="#b8860b">
      <ul className="mg-list">
        {[...notes].sort(byNewest).map((n) => (
          <li key={n.id}>
            <button type="button" className="mg-row mg-row--button" onClick={() => setOpen(n)}>
              <span className="mg-row__main">
                <strong>{n.title}</strong>
                <small className="mg-muted mg-ellipsis">
                  {stamp(n.at)} · {n.body.split('\n')[0]}
                </small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </AppShell>
  )
}

export function HealthApp({ onClose }: Props) {
  const toMin = (at: string) => Number(at.slice(11, 13)) * 60 + Number(at.slice(14, 16))
  const x0 = toMin(pulse[0].at)
  const x1 = toMin(pulse[pulse.length - 1].at)
  const X = (at: string) => 30 + ((toMin(at) - x0) / (x1 - x0)) * 300
  const Y = (bpm: number) => 150 - ((bpm - 20) / 140) * 130
  const pts = pulse.filter((p) => p.bpm !== null)
  return (
    <AppShell title="Hälsa" onBack={onClose} tint="#e0457b">
      <p className="mg-pad mg-small">{healthProfile}</p>
      <h4 className="mg-section">Puls · {longDay(pulse[0].at)}</h4>
      <svg className="mg-chart" viewBox="0 0 340 175" role="img" aria-label="Pulsgraf">
        {[40, 80, 120, 160].map((b) => (
          <g key={b}>
            <line x1="30" x2="330" y1={Y(b)} y2={Y(b)} stroke="#333" />
            <text x="2" y={Y(b) + 4} fontSize="10" fill="#999">
              {b}
            </text>
          </g>
        ))}
        {['2026-12-12T20:00', '2026-12-12T21:00', '2026-12-12T22:00', '2026-12-12T23:00'].map((t) => (
          <text key={t} x={X(t)} y="170" fontSize="10" fill="#999" textAnchor="middle">
            {time(t)}
          </text>
        ))}
        <polyline points={pts.map((p) => `${X(p.at)},${Y(p.bpm!)}`).join(' ')} fill="none" stroke="#e0457b" strokeWidth="2" />
        {pts.map((p) => (
          <circle key={p.at} cx={X(p.at)} cy={Y(p.bpm!)} r="2.5" fill="#e0457b" />
        ))}
      </svg>
      <ul className="mg-list mg-pad">
        {pts.slice(-7).map((p) => (
          <li key={p.at} className="mg-row">
            <span className="mg-time">{time(p.at)}</span>
            <span className="mg-row__main">{p.bpm} slag/min</span>
          </li>
        ))}
      </ul>
      <h4 className="mg-section">Händelser</h4>
      <ul className="mg-list">
        {healthEvents.map((e, i) => (
          <li key={i} className={`mg-row${e.alert ? ' mg-alert' : ''}`}>
            <span className="mg-time">{time(e.at)}</span>
            <span className="mg-row__main">{e.text}</span>
          </li>
        ))}
      </ul>
    </AppShell>
  )
}

export function GateApp({ onClose }: Props) {
  const [tab, setTab] = useState<'log' | 'cam'>('log')
  return (
    <AppShell
      title="Varvsgrind"
      onBack={onClose}
      tint="#f08a24"
      tabs={
        <>
          <Tab active={tab === 'log'} onClick={() => setTab('log')}>
            Grindlogg
          </Tab>
          <Tab active={tab === 'cam'} onClick={() => setTab('cam')}>
            Kameror
          </Tab>
        </>
      }
    >
      {tab === 'log' ? (
        <>
          <p className="mg-pad mg-small mg-muted">Lindqvists Båtvarv · Varvsvägen 7 · Grind 1</p>
          <ul className="mg-list">
            {[...gateLog].sort(byNewest).map((g) => (
              <li key={g.at} className={`mg-row${g.text.includes('nekad') ? ' mg-alert' : ''}`}>
                <span className="mg-time">{stamp(g.at)}</span>
                <span className="mg-row__main">{g.text}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          {cameras.map((c) => (
            <div key={c.name} className="mg-camera">
              <h4 className="mg-section">
                📷 {c.name} <small className="mg-muted">· {c.status}</small>
              </h4>
              <ul className="mg-list">
                {[...c.clips].sort(byNewest).map((clip) => (
                  <li key={clip.at} className="mg-row mg-row--clip">
                    <span className="mg-clip-thumb" aria-hidden="true">
                      ▶
                    </span>
                    <span className="mg-row__main">
                      <small className="mg-muted">{stamp(clip.at)}</small>
                      {clip.text}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="mg-pad mg-small mg-muted">{cameraNote}</p>
        </>
      )}
    </AppShell>
  )
}

export function PayApp({ onClose }: Props) {
  return (
    <AppShell title="Snabbis" onBack={onClose} tint="#7b5cd6">
      <ul className="mg-list">
        {[...payments].sort(byNewest).map((p) => (
          <li key={p.at + p.who} className="mg-row">
            <span className="mg-row__main">
              <strong>{p.who}</strong>
              <small className="mg-muted">
                {stamp(p.at)} · {p.text}
              </small>
            </span>
            <span className={p.amount < 0 ? 'mg-red' : 'mg-green'}>{kr(p.amount)}</span>
          </li>
        ))}
      </ul>
    </AppShell>
  )
}

export function SettingsApp({ onClose, onReplayIntro }: Props & { onReplayIntro: () => void }) {
  return (
    <AppShell title="Inställningar" onBack={onClose} tint="#8a8f98">
      <h4 className="mg-section">Skärmtid · {longDay('2026-12-12')}</h4>
      <ul className="mg-list">
        {screenTime.map((s) => (
          <li key={s.from} className="mg-row">
            <span className="mg-time">
              {time(s.from)}–{time(s.to)}
            </span>
            <span className="mg-row__main">{s.apps}</span>
          </li>
        ))}
      </ul>
      <h4 className="mg-section">Enhet</h4>
      <dl className="mg-fields mg-pad">
        <dt>namn</dt>
        <dd>Henriks telefon</dd>
        <dt>batteri</dt>
        <dd>31 %</dd>
        <dt>wifi</dt>
        <dd>Varvet_Gast (ansluten i går 22.58)</dd>
        <dt>bluetooth</dt>
        <dd>Henriks klocka (senast synkad i går 23.41)</dd>
      </dl>
      <div className="mg-pad">
        <button type="button" className="mg-button mg-button--ghost" onClick={onReplayIntro}>
          Spela introt igen
        </button>
      </div>
    </AppShell>
  )
}
