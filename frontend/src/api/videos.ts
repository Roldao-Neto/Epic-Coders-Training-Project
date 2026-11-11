import { apiFetch } from './http'
import type { Question, Reaction, Video, VideoCreateInput, VideoInput } from './types'

const videosPath = '/api/videos'
const videoPath = (id: number) => `${videosPath}/${id}`

export function listVideos(): Promise<Video[]> {
  return apiFetch<Video[]>(videosPath)
}

export function getVideo(id: number): Promise<Video> {
  return apiFetch<Video>(videoPath(id))
}

export function listVideoQuestions(id: number): Promise<Question[]> {
  return apiFetch<Question[]>(`${videoPath(id)}/questions`)
}

export function likeVideo(id: number): Promise<Reaction> {
  return apiFetch<Reaction>(`${videoPath(id)}/like`, { method: 'POST' })
}

export function dislikeVideo(id: number): Promise<Reaction> {
  return apiFetch<Reaction>(`${videoPath(id)}/dislike`, { method: 'POST' })
}

export function createVideo(input: VideoCreateInput): Promise<Video> {
  return apiFetch<Video>(videosPath, { method: 'POST', json: input })
}

export function updateVideo(id: number, input: VideoInput): Promise<Video> {
  return apiFetch<Video>(videoPath(id), { method: 'PUT', json: input })
}

export function deleteVideo(id: number): Promise<void> {
  return apiFetch<void>(videoPath(id), { method: 'DELETE' })
}

export function listPendingVideos(): Promise<Video[]> {
  return apiFetch<Video[]>(`${videosPath}/pending`)
}

export function approveVideo(id: number): Promise<Video> {
  return apiFetch<Video>(`${videoPath(id)}/approve`, { method: 'POST' })
}

export function rejectVideo(id: number, reason: string): Promise<Video> {
  return apiFetch<Video>(`${videoPath(id)}/reject`, { method: 'POST', json: { reason } })
}

export function placeVideo(id: number, roadmapId: number, position: number): Promise<Video> {
  return apiFetch<Video>(`${videoPath(id)}/placement`, { method: 'PUT', json: { roadmapId, position } })
}
