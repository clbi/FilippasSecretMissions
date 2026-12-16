import { useState } from 'react'
import { mails } from '../content/mail'
import type { Mail } from '../content/types'
import { byNewest, stamp } from '../format'
import { AppShell, Empty, Tab } from '../ui'

type Folder = Mail['folder']
const names: Record<Folder, string> = { inbox: 'Inkorg', sent: 'Skickat', trash: 'Papperskorg' }

export default function MailApp({ onClose }: { onClose: () => void }) {
  const [folder, setFolder] = useState<Folder>('inbox')
  const [open, setOpen] = useState<Mail | null>(null)

  if (open) {
    return (
      <AppShell title="" onBack={() => setOpen(null)} backLabel={names[open.folder]} tint="#d9534f">
        <article className="mg-mail">
          <h3>{open.subject}</h3>
          <p className="mg-small">
            <strong>Från:</strong> {open.from}
            <br />
            <strong>Till:</strong> {open.to}
            <br />
            <span className="mg-muted">{stamp(open.at)}</span>
          </p>
          {open.deletedAt && <p className="mg-warning">🗑️ Raderat {stamp(open.deletedAt)}</p>}
          {open.attachment && <p className="mg-attachment">📎 {open.attachment}</p>}
          <div className="mg-mail__body">{open.body}</div>
        </article>
      </AppShell>
    )
  }

  const list = mails.filter((m) => m.folder === folder).sort(byNewest)
  return (
    <AppShell
      title="Mejl"
      onBack={onClose}
      tint="#d9534f"
      tabs={(Object.keys(names) as Folder[]).map((f) => (
        <Tab key={f} active={folder === f} onClick={() => setFolder(f)}>
          {names[f]}
        </Tab>
      ))}
    >
      {list.length === 0 && <Empty>Inga mejl.</Empty>}
      <ul className="mg-list">
        {list.map((m) => (
          <li key={m.id}>
            <button type="button" className="mg-row mg-row--button mg-row--mail" onClick={() => setOpen(m)}>
              <span className="mg-row__main">
                <strong className={m.unread ? 'mg-unread' : undefined}>
                  {folder === 'sent' ? `Till: ${m.to}` : m.from.replace(/ <.*>/, '')}
                </strong>
                <span className="mg-ellipsis">{m.subject}</span>
                <small className="mg-muted mg-ellipsis">{m.body.replace(/\n/g, ' ')}</small>
              </span>
              <span className="mg-muted mg-small">{stamp(m.at)}</span>
            </button>
          </li>
        ))}
      </ul>
    </AppShell>
  )
}
