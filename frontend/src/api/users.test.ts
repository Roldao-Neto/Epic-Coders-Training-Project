import { mockFetch } from '@/test/fetchMock'
import { ApiError } from './http'
import type { UserProfile, VideoBannedUser } from './types'
import { banFromVideos, getMyProfile, getUser, listVideoBans, unbanFromVideos } from './users'

const profile: UserProfile = {
  id: 7,
  username: 'ada',
  creationDate: '2026-01-10T09:00:00Z',
  teamId: 4,
  isBannedFromVideos: false,
  metrics: {
    attempts: 3,
    accepted: 1,
    wrongAnswer: 2,
    timeLimit: 0,
    memoryLimit: 0,
    runtimeError: 0,
    compilationError: 0,
    idlenessLimitExceeded: 0,
    securityViolation: 0,
  },
  solved: [{ id: 1, title: 'Soma' }],
  tried: [{ id: 2, title: 'Grafo', lastVerdict: 'WrongAnswer' }],
}

test('getUser reads the profile', async () => {
  mockFetch({ 'GET /api/users/7': { status: 200, body: profile } })

  await expect(getUser(7)).resolves.toEqual(profile)
})

test('getUser rejects with a 404 ApiError for a missing user', async () => {
  mockFetch({ 'GET /api/users/8': { status: 404, body: { title: 'Not Found', detail: 'User not found.' } } })

  const error = await getUser(8).catch((caught: unknown) => caught)

  expect(error).toBeInstanceOf(ApiError)
  expect(error).toMatchObject({ status: 404, detail: 'User not found.' })
})

test('getMyProfile reads the signed-in profile', async () => {
  mockFetch({ 'GET /api/users/me': { status: 200, body: profile } })

  await expect(getMyProfile()).resolves.toEqual(profile)
})

test('listVideoBans reads the banned users', async () => {
  const banned: VideoBannedUser = { id: 9, username: 'grace', bannedWhen: '2026-11-01T10:00:00Z' }
  mockFetch({ 'GET /api/users/video-bans': { status: 200, body: [banned] } })

  await expect(listVideoBans()).resolves.toEqual([banned])
})

test('banFromVideos puts and unbanFromVideos deletes the ban without a body, resolving on 204', async () => {
  const { calls } = mockFetch({
    'PUT /api/users/9/video-ban': { status: 204 },
    'DELETE /api/users/9/video-ban': { status: 204 },
  })

  await expect(banFromVideos(9)).resolves.toBeUndefined()
  await expect(unbanFromVideos(9)).resolves.toBeUndefined()
  expect(calls('PUT /api/users/9/video-ban')[0][1]?.body).toBeUndefined()
  expect(calls('DELETE /api/users/9/video-ban')).toHaveLength(1)
})

test('banFromVideos rejects with the 404 detail for an admin or deactivated account', async () => {
  mockFetch({ 'PUT /api/users/3/video-ban': { status: 404, body: { title: 'Not Found', detail: 'User not found.' } } })

  await expect(banFromVideos(3)).rejects.toMatchObject({ status: 404, detail: 'User not found.' })
})
