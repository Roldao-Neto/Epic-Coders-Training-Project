import { mockFetch } from '@/test/fetchMock'
import { ApiError } from './http'
import type { UserProfile } from './types'
import { getUser } from './users'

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
