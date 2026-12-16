// Typad klient mot Go-API:t. Typerna genereras från api/openapi.yaml med `npm run gen:api`.
import type { components } from './schema'

export type Schemas = components['schemas']
export type Phase = Schemas['Phase']
export type GamePublic = Schemas['GamePublic']
export type PlayerPublic = Schemas['PlayerPublic']
export type Me = Schemas['Me']
export type Mission = Schemas['Mission']
export type Stats = Schemas['Stats']

/** Fel från API:t. `message` är svensk text som kan visas direkt. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

const hostKeyStorage = (code: string) => `fsm.hostKey.${code}`

/** Spelledarnyckeln sparas i webbläsaren när spelledaren öppnar sin länk (/h/KOD#nyckel). */
export const hostKey = {
  get: (code: string) => localStorage.getItem(hostKeyStorage(code)),
  set: (code: string, key: string) => localStorage.setItem(hostKeyStorage(code), key),
  clear: (code: string) => localStorage.removeItem(hostKeyStorage(code)),
}

type Options = { method?: string; body?: unknown; hostCode?: string }

/** Anropa API:t. Med `hostCode` skickas spelledarnyckeln för det spelet. */
export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
  if (opts.hostCode) {
    const key = hostKey.get(opts.hostCode)
    if (key) headers.Authorization = `Bearer ${key}`
  }
  const res = await fetch(path, {
    method: opts.method ?? (opts.body === undefined ? 'GET' : 'POST'),
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    credentials: 'same-origin',
  })
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    throw new ApiError(res.status, data?.message ?? 'Något gick fel. Försök igen.')
  }
  return data as T
}
