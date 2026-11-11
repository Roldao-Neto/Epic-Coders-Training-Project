import { apiFetch } from './http'
import type { UserProfile, VideoBannedUser } from './types'

const usersPath = '/api/users'
const videoBanPath = (id: number) => `${usersPath}/${id}/video-ban`

export function getUser(id: number): Promise<UserProfile> {
  return apiFetch<UserProfile>(`${usersPath}/${id}`)
}

export function getMyProfile(): Promise<UserProfile> {
  return apiFetch<UserProfile>(`${usersPath}/me`)
}

export function listVideoBans(): Promise<VideoBannedUser[]> {
  return apiFetch<VideoBannedUser[]>(`${usersPath}/video-bans`)
}

export function banFromVideos(id: number): Promise<void> {
  return apiFetch<void>(videoBanPath(id), { method: 'PUT' })
}

export function unbanFromVideos(id: number): Promise<void> {
  return apiFetch<void>(videoBanPath(id), { method: 'DELETE' })
}
