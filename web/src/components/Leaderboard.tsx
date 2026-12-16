import type { AvatarValue } from '../design/avatar'
import { Avatar } from './Avatar'
import './components.css'

export type LeaderboardEntry = { id: string; name: string; avatar: AvatarValue; points: number; place: number }

const medal = (place: number) => (place === 1 ? '🥇' : place === 2 ? '🥈' : place === 3 ? '🥉' : `${place}.`)

/** Topplista. Ordningen och placeringen kommer från servern (lika poäng avgörs där). */
export function Leaderboard({ entries }: { entries: LeaderboardEntry[] }) {
  return (
    <ol className="fsm-leaderboard" aria-label="Topplista">
      {entries.map((e) => (
        <li key={e.id} className={['fsm-leaderboard__row', e.place === 1 && 'fsm-leaderboard__row--first'].filter(Boolean).join(' ')}>
          <span className="fsm-leaderboard__place" aria-label={`Plats ${e.place}`}>
            {medal(e.place)}
          </span>
          <Avatar avatar={e.avatar} size={44} />
          <span className="fsm-leaderboard__name">{e.name}</span>
          <span className="fsm-leaderboard__points">
            {e.points} <span className="fsm-sr-only">poäng</span>
            <span aria-hidden="true">p</span>
          </span>
        </li>
      ))}
    </ol>
  )
}
