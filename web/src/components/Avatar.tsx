// Deltagarens figur: en egen rund "rymdkadett" med bubbelhjälm, ritad som SVG.
import { colorById, type AvatarValue } from '../design/avatar'

type Props = {
  avatar: AvatarValue
  /** Bredd i pixlar. Höjden blir 1,34 × bredden. */
  size?: number
  /** Namn för skärmläsare. Utan namn räknas figuren som dekoration. */
  name?: string
  /** Låter figuren gunga lite (t.ex. i lobbyn). */
  bob?: boolean
  className?: string
}

export function Avatar({ avatar, size = 80, name, bob, className }: Props) {
  const c = colorById(avatar.color)
  const cls = ['fsm-avatar', bob && 'fsm-avatar--bob', className].filter(Boolean).join(' ')
  return (
    <svg
      className={cls}
      width={size}
      height={size * 1.34}
      viewBox="0 -14 100 134"
      role={name ? 'img' : undefined}
      aria-label={name ? `${name} (figur)` : undefined}
      aria-hidden={name ? undefined : true}
    >
      {/* Fötter */}
      <rect x="31" y="100" width="15" height="14" rx="7" fill={c.shade} />
      <rect x="54" y="100" width="15" height="14" rx="7" fill={c.shade} />
      {/* Kropp */}
      <ellipse cx="50" cy="88" rx="28" ry="22" fill={c.shade} />
      <ellipse cx="50" cy="85" rx="27" ry="20" fill={c.main} />
      {/* Armar */}
      <ellipse cx="21" cy="86" rx="7" ry="11" fill={c.shade} transform="rotate(18 21 86)" />
      <ellipse cx="79" cy="86" rx="7" ry="11" fill={c.shade} transform="rotate(-18 79 86)" />
      {/* Bröstmärke med emoji */}
      <circle cx="50" cy="89" r="11" fill="#ffffff" opacity="0.92" />
      <circle cx="50" cy="89" r="11" fill="none" stroke={c.shade} strokeWidth="2" />
      {avatar.emoji ? (
        <text x="50" y="89" textAnchor="middle" dominantBaseline="central" fontSize="13">
          {avatar.emoji}
        </text>
      ) : (
        <path d="M50 82 l2.2 4.6 5 .7 -3.6 3.5 .9 5 -4.5-2.4 -4.5 2.4 .9-5 -3.6-3.5 5-.7z" fill={c.shade} />
      )}
      {/* Huva */}
      <circle cx="50" cy="48" r="29" fill={c.shade} />
      <circle cx="50" cy="46" r="28" fill={c.main} />
      {/* Bultar */}
      <circle cx="22" cy="50" r="4.5" fill={c.shade} />
      <circle cx="78" cy="50" r="4.5" fill={c.shade} />
      {/* Bubbelhjälm med ansikte */}
      <circle cx="50" cy="49" r="20" fill="#141b46" />
      <circle cx="50" cy="49" r="20" fill="none" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="2.5" />
      <circle cx="42.5" cy="47" r="4.6" fill="#ffffff" />
      <circle cx="57.5" cy="47" r="4.6" fill="#ffffff" />
      <circle cx="43.5" cy="48" r="2.3" fill="#141b46" />
      <circle cx="58.5" cy="48" r="2.3" fill="#141b46" />
      <path d="M43 56 q7 6 14 0" stroke="#ffffff" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <circle cx="37" cy="54" r="2.6" fill="#ff8fb1" opacity="0.7" />
      <circle cx="63" cy="54" r="2.6" fill="#ff8fb1" opacity="0.7" />
      {/* Glans */}
      <path d="M36 40 q5 -9 15 -10" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="3" fill="none" strokeLinecap="round" />
      <Hat id={avatar.hat} />
    </svg>
  )
}

function Hat({ id }: { id?: string }) {
  switch (id) {
    case 'antenna':
      return (
        <g>
          <line x1="50" y1="19" x2="50" y2="2" stroke="#c8cde8" strokeWidth="3" strokeLinecap="round" />
          <circle cx="50" cy="0" r="5.5" fill="#ffd23f" />
          <circle cx="48.5" cy="-1.5" r="1.8" fill="#ffffff" />
        </g>
      )
    case 'crown':
      return (
        <g>
          <path d="M32 24 L32 8 L41 16 L50 3 L59 16 L68 8 L68 24 Z" fill="#ffd23f" stroke="#c99a12" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="50" cy="17" r="3" fill="#ff4d5e" />
          <circle cx="39" cy="20" r="2" fill="#3ef0c8" />
          <circle cx="61" cy="20" r="2" fill="#3ef0c8" />
        </g>
      )
    case 'cap':
      return (
        <g>
          <path d="M27 26 a23 19 0 0 1 46 0 z" fill="#2858c4" />
          <path d="M60 25 q18 -2 24 4 q-12 3 -26 1 z" fill="#1d3f94" />
          <circle cx="50" cy="8" r="3" fill="#ffffff" />
        </g>
      )
    case 'propeller':
      return (
        <g>
          <path d="M33 22 a17 14 0 0 1 34 0 z" fill="#ff4d5e" />
          <path d="M50 8 v-6" stroke="#4a4f66" strokeWidth="3" />
          <ellipse cx="40" cy="1" rx="10" ry="3.5" fill="#ffd23f" />
          <ellipse cx="60" cy="1" rx="10" ry="3.5" fill="#4d8bff" />
          <circle cx="50" cy="1" r="3" fill="#4a4f66" />
        </g>
      )
    case 'bow':
      return (
        <g transform="translate(66 18) rotate(20)">
          <path d="M0 0 L-13 -9 L-13 9 Z" fill="#ff7ad1" stroke="#cc479f" strokeWidth="2" strokeLinejoin="round" />
          <path d="M0 0 L13 -9 L13 9 Z" fill="#ff7ad1" stroke="#cc479f" strokeWidth="2" strokeLinejoin="round" />
          <circle r="4" fill="#cc479f" />
        </g>
      )
    case 'wizard':
      return (
        <g>
          <path d="M30 24 L52 -12 L70 24 Z" fill="#6e43cf" stroke="#4a2a99" strokeWidth="2" strokeLinejoin="round" />
          <ellipse cx="50" cy="24" rx="25" ry="5" fill="#4a2a99" />
          <path d="M48 6 l1.5 3 3.3.5 -2.4 2.3 .6 3.3 -3-1.6 -3 1.6 .6-3.3 -2.4-2.3 3.3-.5z" fill="#ffd23f" />
          <circle cx="57" cy="16" r="1.8" fill="#ffd23f" />
        </g>
      )
    case 'santa':
      return (
        <g>
          <path d="M28 22 Q40 -10 66 -2 Q76 2 80 14 L72 16 Q66 6 62 10 L70 22 Z" fill="#e8434f" />
          <rect x="25" y="17" width="50" height="10" rx="5" fill="#ffffff" />
          <circle cx="80" cy="15" r="6" fill="#ffffff" />
        </g>
      )
    case 'reindeer':
      return (
        <g stroke="#8a5a32" strokeWidth="4" strokeLinecap="round" fill="none">
          <path d="M34 22 L26 4 M29 11 L20 9 M27 6 L30 -3" />
          <path d="M66 22 L74 4 M71 11 L80 9 M73 6 L70 -3" />
        </g>
      )
    default:
      return null
  }
}
