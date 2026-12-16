import { api } from '../api/client'
import type { components } from '../api/schema'

export type MysteryState = components['schemas']['MysteryState']
export type MysteryLeaderboard = components['schemas']['MysteryLeaderboard']
export type AccuseResponse = components['schemas']['MysteryAccuseResponse']

export const mysteryApi = {
  state: () => api<MysteryState>('/api/mordgata/state'),
  accuse: (suspectId: string) => api<AccuseResponse>('/api/mordgata/guesses', { body: { suspectId } }),
  submitScore: (name: string) => api<MysteryLeaderboard>('/api/mordgata/score', { body: { name } }),
  leaderboard: () => api<MysteryLeaderboard>('/api/mordgata/leaderboard'),
}
