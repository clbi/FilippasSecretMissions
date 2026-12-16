// Enkel rymdkadett som SVG. Ström C:s riktiga figur kan ersätta den här.
import { colorHex, type Avatar } from './avatar'

export function AvatarFigure({ avatar, size = 48, title }: { avatar: Avatar; size?: number; title?: string }) {
  const body = colorHex(avatar.color)
  const hat = avatar.hat ?? 'none'
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={title ?? 'Figur'}>
      {/* kropp: rund dräkt med bälte */}
      <ellipse cx="50" cy="74" rx="28" ry="22" fill={body} stroke="#0b1033" strokeWidth="3" />
      <rect x="24" y="76" width="52" height="5" fill="#0b1033" opacity="0.25" />
      {/* hjälm: glasbubbla med ansikte */}
      <circle cx="50" cy="42" r="24" fill="#cdefff" stroke="#0b1033" strokeWidth="3" />
      <circle cx="50" cy="44" r="16" fill="#ffe0c2" />
      <circle cx="44" cy="42" r="2.6" fill="#0b1033" />
      <circle cx="56" cy="42" r="2.6" fill="#0b1033" />
      <path d="M44 50 Q50 55 56 50" fill="none" stroke="#0b1033" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M33 32 Q38 24 46 22" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity="0.8" />
      {avatar.emoji && (
        <text x="50" y="90" textAnchor="middle" fontSize="14">
          {avatar.emoji}
        </text>
      )}
      {hat === 'santa' && (
        <g>
          <path d="M30 26 Q50 -6 74 22 Z" fill="#e33b3b" />
          <rect x="26" y="20" width="50" height="9" rx="4.5" fill="#fff" />
          <circle cx="76" cy="16" r="5" fill="#fff" />
        </g>
      )}
      {hat === 'crown' && <path d="M32 24 L36 8 L44 18 L50 4 L56 18 L64 8 L68 24 Z" fill="#ffcf33" stroke="#0b1033" strokeWidth="2" />}
      {hat === 'cap' && (
        <g>
          <path d="M28 26 Q50 4 72 26 Z" fill="#4d8bff" stroke="#0b1033" strokeWidth="2" />
          <rect x="60" y="22" width="26" height="6" rx="3" fill="#4d8bff" stroke="#0b1033" strokeWidth="2" />
        </g>
      )}
      {hat === 'tophat' && (
        <g>
          <rect x="34" y="2" width="32" height="20" rx="2" fill="#222" />
          <rect x="26" y="20" width="48" height="6" rx="3" fill="#222" />
        </g>
      )}
      {hat === 'antenna' && (
        <g>
          <line x1="50" y1="22" x2="50" y2="6" stroke="#0b1033" strokeWidth="3" />
          <circle cx="50" cy="6" r="5" fill="#ff5d6c" />
        </g>
      )}
    </svg>
  )
}
