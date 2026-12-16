/** Spelkoden: 6 tecken utan förväxlingsbara tecken (inga I, O, 0, 1). */
export const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/

export function normalizeCode(v: string) {
  return v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
}
