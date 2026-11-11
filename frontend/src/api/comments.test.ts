import { mockFetch, sentJson } from '@/test/fetchMock'
import { createComment, deleteComment, listComments, replyToComment } from './comments'
import { ApiError } from './http'
import type { Comment } from './types'

const reply: Comment = {
  id: 12,
  authorId: 9,
  authorUsername: 'grace',
  text: 'Concordo.',
  date: '2026-11-10T12:30:00Z',
  isDeleted: false,
  replies: [],
}

const comment: Comment = {
  id: 11,
  authorId: 7,
  authorUsername: 'ada',
  text: '[comentário removido]',
  date: '2026-11-10T12:00:00Z',
  isDeleted: true,
  replies: [reply],
}

test('listComments reads the thread tree of a video', async () => {
  mockFetch({ 'GET /api/videos/8/comments': { status: 200, body: [comment] } })

  await expect(listComments(8)).resolves.toEqual([comment])
})

test('createComment posts the text to the video and returns the 201 body', async () => {
  const { calls } = mockFetch({ 'POST /api/videos/8/comments': { status: 201, body: reply } })

  await expect(createComment(8, 'Concordo.')).resolves.toEqual(reply)
  expect(sentJson(calls('POST /api/videos/8/comments')[0])).toEqual({ text: 'Concordo.' })
})

test('replyToComment posts the text to the parent comment', async () => {
  const { calls } = mockFetch({ 'POST /api/comments/11/replies': { status: 201, body: reply } })

  await expect(replyToComment(11, 'Concordo.')).resolves.toEqual(reply)
  expect(sentJson(calls('POST /api/comments/11/replies')[0])).toEqual({ text: 'Concordo.' })
})

test('deleteComment resolves on 204', async () => {
  const { calls } = mockFetch({ 'DELETE /api/comments/12': { status: 204 } })

  await expect(deleteComment(12)).resolves.toBeUndefined()
  expect(calls('DELETE /api/comments/12')).toHaveLength(1)
})

test('a 409 problem on reply to a removed comment surfaces its detail', async () => {
  mockFetch({
    'POST /api/comments/11/replies': {
      status: 409,
      body: { title: 'Conflict', detail: 'Cannot reply to a deleted comment.', status: 409 },
    },
  })

  const error = await replyToComment(11, 'Oi').catch((caught: unknown) => caught)

  expect(error).toBeInstanceOf(ApiError)
  expect(error).toMatchObject({ status: 409, detail: 'Cannot reply to a deleted comment.' })
})
