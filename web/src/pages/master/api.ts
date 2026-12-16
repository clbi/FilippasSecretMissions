import { api } from '../../api/client'
import type { components } from '../../api/schema'

export type MasterMe = components['schemas']['MasterMe']
export type MasterDashboard = components['schemas']['MasterDashboard']
export type MasterDay = components['schemas']['MasterDay']

export const masterApi = {
  me: () => api<MasterMe>('/api/master/me'),
  login: (email: string, password: string) => api<MasterMe>('/api/master/login', { body: { email, password } }),
  logout: () => api<void>('/api/master/logout', { method: 'POST' }),
  dashboard: () => api<MasterDashboard>('/api/master/dashboard'),
}
