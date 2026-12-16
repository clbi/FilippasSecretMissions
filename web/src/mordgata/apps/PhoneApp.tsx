import { useState } from 'react'
import { calls, contacts } from '../content/phone'
import type { CallKind, Contact } from '../content/types'
import { stamp } from '../format'
import { AppShell, Initials, Tab } from '../ui'

const kindText: Record<CallKind, string> = {
  missed: 'Missat',
  in: 'Inkommande',
  out: 'Utgående',
  video: 'Videosamtal',
  rejected: 'Avvisat',
}
const kindIcon: Record<CallKind, string> = { missed: '↙', in: '↙', out: '↗', video: '📹', rejected: '⊘' }

export default function PhoneApp({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<'recent' | 'contacts'>('recent')
  const [open, setOpen] = useState<Contact | null>(null)

  if (open) {
    return (
      <AppShell title="" onBack={() => setOpen(null)} backLabel="Kontakter" tint="#2fbf71">
        <div className="mg-contact">
          <Initials name={open.name} size={84} />
          <h3>{open.name}</h3>
          {open.label && <p className="mg-muted">{open.label}</p>}
          <dl className="mg-fields">
            <dt>mobil</dt>
            <dd>{open.number}</dd>
            {open.address && (
              <>
                <dt>adress</dt>
                <dd>{open.address}</dd>
              </>
            )}
            {open.note && (
              <>
                <dt>anteckning</dt>
                <dd>{open.note}</dd>
              </>
            )}
          </dl>
          <h4 className="mg-section">Samtal</h4>
          <ul className="mg-list">
            {calls
              .filter((c) => c.who === open.name)
              .map((c) => (
                <li key={c.at} className="mg-row">
                  <span>{kindText[c.kind]}{c.minutes ? `, ${c.minutes} min` : ''}</span>
                  <span className="mg-muted">{stamp(c.at)}</span>
                </li>
              ))}
          </ul>
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell
      title="Telefon"
      onBack={onClose}
      tint="#2fbf71"
      tabs={
        <>
          <Tab active={tab === 'recent'} onClick={() => setTab('recent')}>
            Senaste
          </Tab>
          <Tab active={tab === 'contacts'} onClick={() => setTab('contacts')}>
            Kontakter
          </Tab>
        </>
      }
    >
      {tab === 'recent' ? (
        <ul className="mg-list">
          {calls.map((c) => (
            <li key={c.at + c.who}>
              <button
                type="button"
                className="mg-row mg-row--button"
                onClick={() => setOpen(contacts.find((k) => k.name === c.who) ?? null)}
              >
                <span className={`mg-call-icon${c.kind === 'missed' ? ' is-missed' : ''}`}>{kindIcon[c.kind]}</span>
                <span className="mg-row__main">
                  <strong className={c.kind === 'missed' ? 'mg-red' : undefined}>{c.who}</strong>
                  <small className="mg-muted">
                    {kindText[c.kind]}
                    {c.minutes ? ` · ${c.minutes} min` : ''}
                  </small>
                </span>
                <span className="mg-muted mg-small">{stamp(c.at)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="mg-list">
          {contacts.map((c) => (
            <li key={c.name}>
              <button type="button" className="mg-row mg-row--button" onClick={() => setOpen(c)}>
                <Initials name={c.name} size={36} />
                <span className="mg-row__main">
                  <strong>{c.name}</strong>
                  {c.label && <small className="mg-muted">{c.label}</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </AppShell>
  )
}
