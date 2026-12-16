// Spel som den här telefonen varit med i, så att startsidan kan visa dem.
export type MyGame = { code: string; name: string; host?: boolean }

const KEY = 'fsm.myGames'

export function listMyGames(): MyGame[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

export function rememberGame(g: MyGame) {
  const rest = listMyGames().filter((x) => x.code !== g.code)
  const prev = listMyGames().find((x) => x.code === g.code)
  const merged = { ...prev, ...g, host: g.host || prev?.host }
  localStorage.setItem(KEY, JSON.stringify([merged, ...rest].slice(0, 10)))
}
