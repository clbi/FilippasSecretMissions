import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '../../api/client'
import { mysteryApi, type MysteryLeaderboard, type MysteryState } from '../api'
import { suspects } from '../content/suspects'
import type { Suspect } from '../content/types'
import { duration } from '../format'
import { AppShell, Initials, Tab } from '../ui'

const notesKey = 'fsm.mordgata.anteckningar'

function useNotes() {
  const [notes, setNotes] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem(notesKey) ?? '{}')
    } catch {
      return {}
    }
  })
  const set = (id: string, text: string) => {
    const next = { ...notes, [id]: text }
    setNotes(next)
    localStorage.setItem(notesKey, JSON.stringify(next))
  }
  return [notes, set] as const
}

function untilText(iso: string) {
  const ms = new Date(iso).getTime() - Date.now()
  if (ms <= 0) return 'nu'
  const h = Math.floor(ms / 3_600_000)
  const m = Math.floor((ms % 3_600_000) / 60_000)
  return h > 0 ? `${h} tim ${m} min` : `${m} min`
}

export default function CaseApp({ onClose }: { onClose: () => void }) {
  const [state, setState] = useState<MysteryState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<'suspects' | 'top'>('suspects')
  const [open, setOpen] = useState<Suspect | null>(null)
  const [result, setResult] = useState<{ suspect: Suspect; correct: boolean } | null>(null)

  const load = useCallback(() => {
    mysteryApi
      .state()
      .then(setState)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Kunde inte nå polisens server.'))
  }, [])
  useEffect(load, [load])

  const accuse = async (s: Suspect) => {
    setError(null)
    try {
      const res = await mysteryApi.accuse(s.id)
      setState(res.state)
      setResult({ suspect: s, correct: res.correct })
      setOpen(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Kunde inte nå polisens server.')
    }
  }

  if (result) {
    return (
      <AppShell title="Utredningen" onBack={() => setResult(null)} backLabel="Akten" tint="#b3202c">
        {result.correct ? (
          <Solved state={state!} suspect={result.suspect} onState={setState} />
        ) : (
          <div className="mg-verdict mg-verdict--wrong">
            <p className="mg-verdict__stamp">FEL SPÅR</p>
            <Initials name={result.suspect.name} color={result.suspect.color} size={72} />
            <p>
              <strong>{result.suspect.name}</strong> släpps efter förhör. Det var inte hen.
            </p>
            <p className="mg-muted">Du får anklaga någon ny i morgon. Gå tillbaka till telefonen och leta vidare.</p>
            <button type="button" className="mg-button" onClick={() => setResult(null)}>
              Tillbaka till akten
            </button>
          </div>
        )}
      </AppShell>
    )
  }

  if (state?.solved && tab === 'suspects' && !open) {
    const caught = suspects.find((s) => state.guesses.some((g) => g.correct && g.suspectId === s.id))!
    return (
      <AppShell
        title="Utredningen"
        onBack={onClose}
        tint="#b3202c"
        tabs={<CaseTabs tab={tab} setTab={setTab} />}
      >
        <Solved state={state} suspect={caught} onState={setState} />
      </AppShell>
    )
  }

  if (open) {
    return (
      <SuspectView
        suspect={open}
        state={state}
        error={error}
        onBack={() => {
          setOpen(null)
          setError(null)
        }}
        onAccuse={accuse}
      />
    )
  }

  const guessed = new Map(state?.guesses.map((g) => [g.suspectId, g]) ?? [])
  return (
    <AppShell title="Utredningen" onBack={onClose} tint="#b3202c" tabs={<CaseTabs tab={tab} setTab={setTab} />}>
      {tab === 'top' ? (
        <Leaderboard />
      ) : (
        <>
          <div className="mg-case-head">
            <p className="mg-small">
              <strong>Ärende 5000-K1213-26.</strong> Henrik Lindqvist, 54, hittad död vid Lindqvists Båtvarv 13 december
              07.10.
            </p>
            {error && <p className="mg-warning">{error}</p>}
            {state && (
              <p className="mg-case-status">
                {state.canGuessToday
                  ? '🔎 Du kan anklaga en person i dag.'
                  : `⏳ Nästa anklagelse om ${untilText(state.nextGuessAt)}.`}{' '}
                <span className="mg-muted">Anklagelser: {state.guesses.length} av 20.</span>
              </p>
            )}
            {state?.startedAt && <Elapsed since={state.startedAt} />}
          </div>
          <ul className="mg-suspects">
            {suspects.map((s) => {
              const g = guessed.get(s.id)
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    className={`mg-suspect${g && !g.correct ? ' is-cleared' : ''}`}
                    onClick={() => setOpen(s)}
                  >
                    <Initials name={s.name} color={s.color} size={52} />
                    <span className="mg-suspect__name">{s.name}</span>
                    <span className="mg-suspect__role">{s.role}</span>
                    {g && !g.correct && <span className="mg-suspect__stamp">FEL SPÅR</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </AppShell>
  )
}

/** Tid sedan spelaren öppnade telefonen, uppdateras varje sekund. */
function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  return <p className="mg-small mg-muted">⏱ Tid sedan start: {duration((now - new Date(since).getTime()) / 1000)}</p>
}

function CaseTabs({ tab, setTab }: { tab: string; setTab: (t: 'suspects' | 'top') => void }) {
  return (
    <>
      <Tab active={tab === 'suspects'} onClick={() => setTab('suspects')}>
        Misstänkta
      </Tab>
      <Tab active={tab === 'top'} onClick={() => setTab('top')}>
        Topplista
      </Tab>
    </>
  )
}

function SuspectView({
  suspect,
  state,
  error,
  onBack,
  onAccuse,
}: {
  suspect: Suspect
  state: MysteryState | null
  error: string | null
  onBack: () => void
  onAccuse: (s: Suspect) => void
}) {
  const [notes, setNote] = useNotes()
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const guessed = state?.guesses.find((g) => g.suspectId === suspect.id)

  return (
    <AppShell title="" onBack={onBack} backLabel="Akten" tint="#b3202c">
      <div className="mg-contact">
        <Initials name={suspect.name} color={suspect.color} size={96} />
        <h3>{suspect.name}</h3>
        <p className="mg-muted">
          {suspect.age} år · {suspect.role}
        </p>
        <p>{suspect.line}</p>
      </div>
      <label className="mg-pad mg-block">
        <span className="mg-small mg-muted">Dina anteckningar (sparas bara i den här telefonen)</span>
        <textarea
          className="mg-textarea"
          rows={4}
          value={notes[suspect.id] ?? ''}
          onChange={(e) => setNote(suspect.id, e.target.value)}
          placeholder="Alibi, motiv, misstankar..."
        />
      </label>
      <div className="mg-pad">
        {error && <p className="mg-warning">{error}</p>}
        {guessed ? (
          <p className="mg-muted">Du har redan anklagat {suspect.name.split(' ')[0]}.</p>
        ) : !state?.canGuessToday ? (
          <p className="mg-muted">Du har redan anklagat någon i dag. Nästa chans om {untilText(state?.nextGuessAt ?? '')}.</p>
        ) : confirm ? (
          <div className="mg-confirm">
            <p>
              Anklaga <strong>{suspect.name}</strong> för mordet på Henrik Lindqvist? Du får bara en anklagelse per dag.
            </p>
            <button
              type="button"
              className="mg-button mg-button--danger"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                await onAccuse(suspect)
                setBusy(false)
              }}
            >
              Ja, anklaga
            </button>
            <button type="button" className="mg-button mg-button--ghost" onClick={() => setConfirm(false)}>
              Avbryt
            </button>
          </div>
        ) : (
          <button type="button" className="mg-button mg-button--danger" onClick={() => setConfirm(true)}>
            ⚖️ Anklaga {suspect.name.split(' ')[0]}
          </button>
        )}
      </div>
    </AppShell>
  )
}

function Solved({
  state,
  suspect,
  onState,
}: {
  state: MysteryState
  suspect: Suspect
  onState: (s: MysteryState) => void
}) {
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [board, setBoard] = useState<MysteryLeaderboard | null>(null)

  const submit = async () => {
    setError(null)
    try {
      setBoard(await mysteryApi.submitScore(name))
      onState({ ...state, scoreName: name.trim() })
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Något gick fel.')
    }
  }

  return (
    <div className="mg-verdict mg-verdict--right">
      <p className="mg-verdict__stamp">LÖST</p>
      <Initials name={suspect.name} color={suspect.color} size={84} />
      <h3>{suspect.name} är gripen</h3>
      <p className="mg-muted">
        Du löste fallet på {state.guesses.length} {state.guesses.length === 1 ? 'anklagelse' : 'anklagelser'}
        {state.solveSeconds != null && (
          <>
            {' '}
            och <strong>{duration(state.solveSeconds)}</strong> från start
          </>
        )}
        .
      </p>
      <div className="mg-solution">
        {state.solution?.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
      {state.scoreName ? (
        <p>
          Du står på topplistan som <strong>{state.scoreName}</strong>.
        </p>
      ) : (
        <form
          className="mg-score-form"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <label>
            <span className="mg-small">Skriv ditt namn på topplistan</span>
            <input className="mg-input" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} />
          </label>
          {error && <p className="mg-warning">{error}</p>}
          <button type="submit" className="mg-button" disabled={!name.trim()}>
            Spara
          </button>
        </form>
      )}
      <Leaderboard initial={board} />
    </div>
  )
}

function Leaderboard({ initial }: { initial?: MysteryLeaderboard | null }) {
  const [board, setBoard] = useState<MysteryLeaderboard | null>(initial ?? null)
  useEffect(() => {
    if (initial) setBoard(initial)
    else mysteryApi.leaderboard().then(setBoard).catch(() => setBoard({ entries: [] }))
  }, [initial])
  return (
    <div className="mg-leaderboard">
      <h4 className="mg-section">🏆 Topplista · Den sista glöggen</h4>
      {!board ? (
        <p className="mg-muted mg-pad">Laddar...</p>
      ) : board.entries.length === 0 ? (
        <p className="mg-muted mg-pad">Ingen har löst fallet än. Bli först!</p>
      ) : (
        <ol className="mg-list">
          {board.entries.map((e) => (
            <li key={e.rank} className="mg-row">
              <span className="mg-rank">{e.rank}</span>
              <span className="mg-row__main">
                <strong>{e.name}</strong>
                <small className="mg-muted">
                  ⏱ {duration(e.solveSeconds)} ·{' '}
                  {new Date(e.solvedAt).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })}
                </small>
              </span>
              <span>
                {e.guesses} {e.guesses === 1 ? 'gissning' : 'gissningar'}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
