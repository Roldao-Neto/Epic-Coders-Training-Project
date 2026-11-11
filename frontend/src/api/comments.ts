import { apiFetch } from './http'
import type { Comment } from './types'

const commentPath = (id: number) => `/api/comments/${id}`

export function listComments(videoId: number): Promise<Comment[]> {
  return apiFetch<Comment[]>(`/api/videos/${videoId}/comments`)
}

export function createComment(videoId: number, text: string): Promise<Comment> {
  return apiFetch<Comment>(`/api/videos/${videoId}/comments`, { method: 'POST', json: { text } })
}

export function replyToComment(id: number, text: string): Promise<Comment> {
  return apiFetch<Comment>(`${commentPath(id)}/replies`, { method: 'POST', json: { text } })
}

export function deleteComment(id: number): Promise<void> {
  return apiFetch<void>(commentPath(id), { method: 'DELETE' })
}
