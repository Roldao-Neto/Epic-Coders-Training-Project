import type { Comment } from '@/api/types'
import { countVisibleComments } from '@/components/commentTree'

const node = (id: number, isDeleted: boolean, replies: Comment[] = []): Comment => ({
  id,
  authorId: 1,
  authorUsername: 'ada',
  text: isDeleted ? '[comentário removido]' : 'Oi',
  date: '2026-11-10T12:00:00Z',
  isDeleted,
  replies,
})

test('counts only non-removed comments at every depth', () => {
  const thread = [node(1, false, [node(2, true, [node(3, false, [node(4, false)])])]), node(5, true)]
  expect(countVisibleComments(thread)).toBe(3)
})

test('an empty thread counts zero', () => {
  expect(countVisibleComments([])).toBe(0)
})
