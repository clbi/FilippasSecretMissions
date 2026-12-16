// Val för deltagarens figur ("rymdkadett"). Värdena sparas i Avatar
// (api/openapi.yaml): color och hat är id:n härifrån, emoji är fri text.

export type AvatarColor = { id: string; label: string; main: string; shade: string }
export type AvatarHat = { id: string; label: string; christmasOnly?: boolean }

export const avatarColors: AvatarColor[] = [
  { id: 'red', label: 'Röd', main: '#ff4d5e', shade: '#c22a3a' },
  { id: 'orange', label: 'Orange', main: '#ff9a3c', shade: '#cc6a14' },
  { id: 'yellow', label: 'Gul', main: '#ffd93f', shade: '#cfa612' },
  { id: 'lime', label: 'Limegrön', main: '#a6f04a', shade: '#6fb51d' },
  { id: 'green', label: 'Grön', main: '#2fcf72', shade: '#16924a' },
  { id: 'cyan', label: 'Turkos', main: '#3ef0d8', shade: '#16b3a0' },
  { id: 'blue', label: 'Blå', main: '#4d8bff', shade: '#2858c4' },
  { id: 'purple', label: 'Lila', main: '#a274ff', shade: '#6e43cf' },
  { id: 'pink', label: 'Rosa', main: '#ff7ad1', shade: '#cc479f' },
  { id: 'white', label: 'Vit', main: '#f2f4ff', shade: '#b5bad6' },
  { id: 'brown', label: 'Brun', main: '#b07a4f', shade: '#7a4f2d' },
  { id: 'black', label: 'Svart', main: '#4a4f66', shade: '#262a3b' },
]

export const avatarHats: AvatarHat[] = [
  { id: 'none', label: 'Ingen' },
  { id: 'antenna', label: 'Antenn' },
  { id: 'crown', label: 'Krona' },
  { id: 'cap', label: 'Keps' },
  { id: 'propeller', label: 'Propeller' },
  { id: 'bow', label: 'Rosett' },
  { id: 'wizard', label: 'Trollkarl' },
  { id: 'santa', label: 'Tomteluva', christmasOnly: true },
  { id: 'reindeer', label: 'Renhorn', christmasOnly: true },
]

export const avatarEmojis = ['⭐', '🚀', '👽', '🪐', '🌙', '🦄', '🐱', '🐶', '🦊', '🐸', '🍕', '⚽', '🎮', '🎸', '💎', '❤️', '🎄', '🎁', '⛄', '🦌']

export type AvatarValue = { color: string; hat?: string; emoji?: string }

export function colorById(id: string | undefined): AvatarColor {
  return avatarColors.find((c) => c.id === id) ?? avatarColors[6]
}

/** Slumpar en figur, t.ex. som förval när man går med. */
export function randomAvatar(theme: 'space' | 'christmas' = 'space'): AvatarValue {
  const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)]
  const hats = avatarHats.filter((h) => theme === 'christmas' || !h.christmasOnly)
  return { color: pick(avatarColors).id, hat: pick(hats).id, emoji: pick(avatarEmojis) }
}
