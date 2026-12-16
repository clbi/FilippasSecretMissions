// Typer för innehållet i offrets telefon. Tider skrivs som 'YYYY-MM-DDTHH:MM' (svensk tid).

export type Suspect = {
  id: string
  name: string
  age: number
  role: string
  /** Neutral rad i Utredningen. Får inte avslöja något. */
  line: string
  color: string
}

export type Contact = {
  name: string
  number: string
  label?: string
  address?: string
  note?: string
}

export type CallKind = 'missed' | 'in' | 'out' | 'video' | 'rejected'
export type Call = { at: string; who: string; kind: CallKind; minutes?: number }

export type Message = {
  at: string
  /** 'me' = Henrik. 'system' = händelse i gruppen. Annars avsändarens namn. */
  from: string
  text?: string
  deleted?: boolean
}
export type Thread = {
  id: string
  title: string
  members?: string[]
  messages: Message[]
}

export type Picture = {
  /** Vad bilden föreställer. Visas som ett illustrerat kort. */
  desc: string
  icon: string
  tone: 'night' | 'warm' | 'sea' | 'grey' | 'party' | 'sun'
}

export type Post = {
  id: string
  author: string
  at: string
  text: string
  picture?: Picture
  place?: string
  live?: string
  likes: number
  comments?: { author: string; at: string; text: string }[]
}

export type Mail = {
  id: string
  folder: 'inbox' | 'sent' | 'trash'
  from: string
  to: string
  at: string
  subject: string
  body: string
  attachment?: string
  deletedAt?: string
  unread?: boolean
}

export type Place = { id: string; name: string; address: string; x: number; y: number }
export type Visit = { from: string; to?: string; place: string }

export type SharedPerson = { name: string; color: string; visits: Visit[] }

export type Photo = Picture & { id: string; at: string; place?: string }

export type CalendarEvent = { at: string; title: string; place?: string; note?: string }

export type Note = { id: string; title: string; at: string; body: string }

export type Payment = { at: string; who: string; amount: number; text: string }
