import { mockFetch, sentJson } from '@/test/fetchMock'
import { ApiError } from './http'
import type { Question, Reaction, Video } from './types'
import {
  approveVideo,
  createVideo,
  deleteVideo,
  dislikeVideo,
  getVideo,
  likeVideo,
  listPendingVideos,
  listVideoQuestions,
  listVideos,
  placeVideo,
  rejectVideo,
  updateVideo,
} from './videos'

const video: Video = {
  id: 8,
  url: 'https://www.youtube.com/watch?v=abc',
  title: 'BFS',
  durationSeconds: 680,
  likes: 4,
  dislikes: 1,
  authorId: 7,
  authorUsername: 'ada',
  roadmapId: 3,
  position: 0,
  status: 'Pending',
  rejectionReason: null,
}

const question: Question = {
  id: 2,
  title: 'Labirinto',
  isExternal: true,
  questionPath: 'https://codeforces.com/problemset/problem/1/A',
  solutionPath: null,
  authorId: 7,
  authorUsername: 'ada',
  videoSolutionId: 8,
  likes: 3,
  dislikes: 0,
}

const reaction: Reaction = { likes: 5, dislikes: 1, liked: true, disliked: false }

const videoInput = { url: video.url, title: 'BFS', durationSeconds: 680 }

test('listVideos, getVideo and listPendingVideos read videos', async () => {
  mockFetch({
    'GET /api/videos': { status: 200, body: [video] },
    'GET /api/videos/8': { status: 200, body: video },
    'GET /api/videos/pending': { status: 200, body: [video] },
  })

  await expect(listVideos()).resolves.toEqual([video])
  await expect(getVideo(8)).resolves.toEqual(video)
  await expect(listPendingVideos()).resolves.toEqual([video])
})

test('listVideoQuestions reads the linked questions', async () => {
  mockFetch({ 'GET /api/videos/8/questions': { status: 200, body: [question] } })

  await expect(listVideoQuestions(8)).resolves.toEqual([question])
})

test('likeVideo and dislikeVideo post without a body and return the reaction', async () => {
  const disliked = { likes: 4, dislikes: 2, liked: false, disliked: true }
  const { calls } = mockFetch({
    'POST /api/videos/8/like': { status: 200, body: reaction },
    'POST /api/videos/8/dislike': { status: 200, body: disliked },
  })

  await expect(likeVideo(8)).resolves.toEqual(reaction)
  await expect(dislikeVideo(8)).resolves.toEqual(disliked)
  expect(calls('POST /api/videos/8/like')[0][1]?.body).toBeUndefined()
})

test('createVideo posts the input with the roadmap and returns the 201 body', async () => {
  const { calls } = mockFetch({ 'POST /api/videos': { status: 201, body: video } })

  await expect(createVideo({ ...videoInput, roadmapId: 3 })).resolves.toEqual(video)
  expect(sentJson(calls('POST /api/videos')[0])).toEqual({ ...videoInput, roadmapId: 3 })
})

test('updateVideo puts url, title and duration', async () => {
  const { calls } = mockFetch({ 'PUT /api/videos/8': { status: 200, body: video } })

  await expect(updateVideo(8, videoInput)).resolves.toEqual(video)
  expect(sentJson(calls('PUT /api/videos/8')[0])).toEqual(videoInput)
})

test('deleteVideo resolves on 204', async () => {
  const { calls } = mockFetch({ 'DELETE /api/videos/8': { status: 204 } })

  await expect(deleteVideo(8)).resolves.toBeUndefined()
  expect(calls('DELETE /api/videos/8')).toHaveLength(1)
})

test('approveVideo posts without a body', async () => {
  const approved = { ...video, status: 'Approved' }
  const { calls } = mockFetch({ 'POST /api/videos/8/approve': { status: 200, body: approved } })

  await expect(approveVideo(8)).resolves.toEqual(approved)
  expect(calls('POST /api/videos/8/approve')[0][1]?.body).toBeUndefined()
})

test('rejectVideo posts the reason', async () => {
  const rejected = { ...video, status: 'Rejected', rejectionReason: 'Áudio ruim.' }
  const { calls } = mockFetch({ 'POST /api/videos/8/reject': { status: 200, body: rejected } })

  await expect(rejectVideo(8, 'Áudio ruim.')).resolves.toEqual(rejected)
  expect(sentJson(calls('POST /api/videos/8/reject')[0])).toEqual({ reason: 'Áudio ruim.' })
})

test('placeVideo puts the roadmap and position', async () => {
  const placed = { ...video, roadmapId: 5, position: 2 }
  const { calls } = mockFetch({ 'PUT /api/videos/8/placement': { status: 200, body: placed } })

  await expect(placeVideo(8, 5, 2)).resolves.toEqual(placed)
  expect(sentJson(calls('PUT /api/videos/8/placement')[0])).toEqual({ roadmapId: 5, position: 2 })
})

test('a 403 problem on create surfaces its detail', async () => {
  mockFetch({
    'POST /api/videos': {
      status: 403,
      body: { title: 'Forbidden', detail: 'You are banned from posting videos.', status: 403 },
    },
  })

  const error = await createVideo({ ...videoInput, roadmapId: 3 }).catch((caught: unknown) => caught)

  expect(error).toBeInstanceOf(ApiError)
  expect(error).toMatchObject({ status: 403, detail: 'You are banned from posting videos.' })
})

test('a 409 problem on approve and a 404 on get surface as ApiError', async () => {
  mockFetch({
    'POST /api/videos/8/approve': { status: 409, body: { title: 'Conflict', detail: 'Video is already approved.', status: 409 } },
    'GET /api/videos/9': { status: 404, body: { title: 'Not Found', detail: 'Video not found.', status: 404 } },
  })

  await expect(approveVideo(8)).rejects.toMatchObject({ status: 409, detail: 'Video is already approved.' })
  await expect(getVideo(9)).rejects.toMatchObject({ status: 404, detail: 'Video not found.' })
})
