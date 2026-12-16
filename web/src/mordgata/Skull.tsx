/** Dödskallen som SVG. Används i hörnet och i introt. */
export function Skull({ size = 28, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path
        d="M32 4C17 4 7 14.5 7 28c0 8 3.6 13.6 9 17v8.5c0 2 1.6 3.5 3.5 3.5H24v-6h4v6h8v-6h4v6h4.5c1.9 0 3.5-1.5 3.5-3.5V45c5.4-3.4 9-9 9-17C57 14.5 47 4 32 4Z"
        fill="#e9e4d8"
      />
      <ellipse className={glow ? 'mg-skull-eye' : undefined} cx="22" cy="29" rx="7" ry="8" fill={glow ? '#ff2a3d' : '#1a1016'} />
      <ellipse className={glow ? 'mg-skull-eye' : undefined} cx="42" cy="29" rx="7" ry="8" fill={glow ? '#ff2a3d' : '#1a1016'} />
      <path d="M32 37l-4 7h8z" fill="#1a1016" />
    </svg>
  )
}
