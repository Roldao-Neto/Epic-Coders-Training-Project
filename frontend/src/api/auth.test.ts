import { getMe, loginUrl, logout } from './auth'
import { ApiError } from './http'
import type { Me } from './types'

const me: Me = { id: 7, username: 'ada', email: 'ada@example.com', role: 'user', githubName: 'Ada Lovelace' }

afterEach(() => {
  vi.unstubAllGlobals()
})

test('getMe reads the session', async () => {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json(me))
  vi.stubGlobal('fetch', fetchMock)

  await expect(getMe()).resolves.toEqual(me)
  expect(fetchMock.mock.calls[0][0]).toBe('/api/auth/me')
})

test('getMe rejects with a 401 ApiError without a session', async () => {
  vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 401 })))

  const error = await getMe().catch((caught: unknown) => caught)

  expect(error).toBeInstanceOf(ApiError)
  expect(error).toMatchObject({ status: 401 })
})

test('logout posts and resolves on 204', async () => {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', fetchMock)

  await expect(logout()).resolves.toBeUndefined()
  expect(fetchMock.mock.calls[0][0]).toBe('/api/auth/logout')
  expect(fetchMock.mock.calls[0][1]?.method).toBe('POST')
})

test('loginUrl without returnUrl', () => {
  expect(loginUrl()).toBe('/api/auth/login')
  expect(loginUrl(null)).toBe('/api/auth/login')
})

test('loginUrl encodes a safe relative returnUrl', () => {
  expect(loginUrl('/times?aba=membros&x=1')).toBe('/api/auth/login?returnUrl=%2Ftimes%3Faba%3Dmembros%26x%3D1')
})

test.each([
  'https://evil.example',
  '//evil.example',
  '/\\evil.example',
  'trilhas',
  '',
  '/\t/evil.com/x',
  '/\n/evil.com',
  '/a\\b',
  '/times /x',
  '/\u0000x',
  `/${'a'.repeat(2048)}`,
])(
  'loginUrl ignores the unsafe returnUrl %j',
  (returnUrl) => {
    expect(loginUrl(returnUrl)).toBe('/api/auth/login')
  },
)
