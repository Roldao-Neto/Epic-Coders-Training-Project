import { apiFetch } from './http'
import type { UserProfile } from './types'

export function getUser(id: number): Promise<UserProfile> {
  return apiFetch<UserProfile>(`/api/users/${id}`)
}
