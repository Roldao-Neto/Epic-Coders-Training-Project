import { ApiError, apiFetch } from './http'

function stubFetch(response: Response) {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(response)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

test('returns the parsed JSON body and sends same-origin JSON requests', async () => {
  const fetchMock = stubFetch(Response.json({ id: 1 }))

  await expect(apiFetch('/api/things', { method: 'POST', json: { name: 'x' } })).resolves.toEqual({ id: 1 })

  const [path, init] = fetchMock.mock.calls[0]
  const headers = new Headers(init?.headers)
  expect(path).toBe('/api/things')
  expect(init?.credentials).toBe('same-origin')
  expect(init?.body).toBe('{"name":"x"}')
  expect(headers.get('Accept')).toBe('application/json')
  expect(headers.get('Content-Type')).toBe('application/json')
})

test('sends no body or content type without json', async () => {
  const fetchMock = stubFetch(Response.json([]))

  await apiFetch('/api/things')

  const init = fetchMock.mock.calls[0][1]
  expect(init?.body).toBeUndefined()
  expect(new Headers(init?.headers).has('Content-Type')).toBe(false)
})

test('returns undefined on 204', async () => {
  stubFetch(new Response(null, { status: 204 }))

  await expect(apiFetch('/api/auth/logout', { method: 'POST' })).resolves.toBeUndefined()
})

test('builds an ApiError from a problem body', async () => {
  stubFetch(
    new Response(JSON.stringify({ title: 'Conflict', detail: 'Already in a team.', status: 409 }), {
      status: 409,
      statusText: 'Conflict',
      headers: { 'Content-Type': 'application/problem+json' },
    }),
  )

  const error = await apiFetch('/api/teams').catch((caught: unknown) => caught)

  expect(error).toBeInstanceOf(ApiError)
  expect(error).toMatchObject({ status: 409, title: 'Conflict', detail: 'Already in a team.' })
})

test('falls back to the status text when the error body is not JSON', async () => {
  stubFetch(new Response('<html>Bad Gateway</html>', { status: 502, statusText: 'Bad Gateway' }))

  const error = await apiFetch('/api/auth/me').catch((caught: unknown) => caught)

  expect(error).toBeInstanceOf(ApiError)
  expect(error).toMatchObject({ status: 502, title: 'Bad Gateway', detail: null })
})
