import type { Comment } from '@/api/types'

export function countVisibleComments(comments: Comment[]): number {
  return comments.reduce(
    (total, comment) => total + (comment.isDeleted ? 0 : 1) + countVisibleComments(comment.replies),
    0,
  )
}
