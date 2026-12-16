import type { Schemas } from '../../../api/client'

export type Avatar = Schemas['Avatar']

export const avatarColors: { id: string; label: string; hex: string }[] = [
  { id: 'red', label: 'Röd', hex: '#ff5d6c' },
  { id: 'orange', label: 'Orange', hex: '#ff9f43' },
  { id: 'yellow', label: 'Gul', hex: '#ffd93d' },
  { id: 'green', label: 'Grön', hex: '#4cd97b' },
  { id: 'cyan', label: 'Turkos', hex: '#3ee0d0' },
  { id: 'blue', label: 'Blå', hex: '#4d8bff' },
  { id: 'purple', label: 'Lila', hex: '#a66bff' },
  { id: 'pink', label: 'Rosa', hex: '#ff7ad9' },
  { id: 'white', label: 'Vit', hex: '#f2f4ff' },
  { id: 'brown', label: 'Brun', hex: '#a8734a' },
]

export const avatarHats: { id: string; label: string; icon: string }[] = [
  { id: 'none', label: 'Ingen hatt', icon: '🚫' },
  { id: 'santa', label: 'Tomteluva', icon: '🎅' },
  { id: 'crown', label: 'Krona', icon: '👑' },
  { id: 'cap', label: 'Keps', icon: '🧢' },
  { id: 'tophat', label: 'Hög hatt', icon: '🎩' },
  { id: 'antenna', label: 'Antenn', icon: '📡' },
]

export const avatarEmojis = ['', '⭐', '🚀', '🐱', '🐶', '🦄', '🍕', '⚽', '🎸', '🌈', '🔥', '❤️']

export const colorHex = (id: string) => avatarColors.find((c) => c.id === id)?.hex ?? '#f2f4ff'
