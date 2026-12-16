import { useState } from 'react'
import { threads } from '../content/messages'
import type { Thread } from '../content/types'
import { day, longDay, stamp, time } from '../format'
import { AppShell, Initials } from '../ui'

const last = (t: Thread) => t.messages[t.messages.length - 1]
const sorted = [...threads].sort((a, b) => last(b).at.localeCompare(last(a).at))

function preview(t: Thread) {
  const m = last(t)
  if (m.deleted) return 'Detta meddelande har raderats'
  const who = m.from === 'me' ? 'Du: ' : t.members && m.from !== 'system' ? `${m.from}: ` : ''
  return who + (m.text ?? '')
}

export default function MessagesApp({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState<Thread | null>(null)
  const [info, setInfo] = useState(false)

  if (open) {
    let lastDay = ''
    return (
      <AppShell
        title={open.title}
        onBack={() => {
          setOpen(null)
          setInfo(false)
        }}
        backLabel="Meddelanden"
        tint="#3a9ad9"
        right={
          open.members ? (
            <button type="button" className="mg-link" onClick={() => setInfo((v) => !v)}>
              Info
            </button>
          ) : undefined
        }
      >
        {info && open.members && (
          <div className="mg-group-info">
            <strong>Gruppinfo</strong>
            <p className="mg-muted">{open.members.length} medlemmar</p>
            <ul>
              {open.members.map((p) => (
                <li key={p}>{p === 'Henrik' ? 'Henrik (du)' : p}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="mg-chat">
          {open.messages.map((m, i) => {
            const d = m.at.slice(0, 10)
            const sep = d !== lastDay
            lastDay = d
            return (
              <div key={i}>
                {sep && <p className="mg-chat__day">{longDay(m.at)}</p>}
                {m.from === 'system' ? (
                  <p className="mg-chat__system">
                    {m.text} · {time(m.at)}
                  </p>
                ) : (
                  <div className={`mg-bubble ${m.from === 'me' ? 'is-me' : 'is-them'}${m.deleted ? ' is-deleted' : ''}`}>
                    {open.members && m.from !== 'me' && <span className="mg-bubble__who">{m.from}</span>}
                    {m.deleted ? <em>🚫 Detta meddelande har raderats</em> : m.text}
                    <span className="mg-bubble__time">{time(m.at)}</span>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell title="Meddelanden" onBack={onClose} tint="#3a9ad9">
      <ul className="mg-list">
        {sorted.map((t) => (
          <li key={t.id}>
            <button type="button" className="mg-row mg-row--button" onClick={() => setOpen(t)}>
              <Initials name={t.title} size={44} />
              <span className="mg-row__main">
                <strong>{t.title}</strong>
                <small className={`mg-muted mg-ellipsis${last(t).deleted ? ' mg-italic' : ''}`}>{preview(t)}</small>
              </span>
              <span className="mg-muted mg-small">{day(last(t).at) === 'i dag' || day(last(t).at) === 'i går' ? stamp(last(t).at) : day(last(t).at)}</span>
            </button>
          </li>
        ))}
      </ul>
    </AppShell>
  )
}
