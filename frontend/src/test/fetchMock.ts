type MockResponse = { status: number; body?: unknown }

export type FetchRoutes = Record<string, MockResponse | MockResponse[]>

function toResponse({ status, body }: MockResponse): Response {
  if (body === undefined || status === 204) return new Response(null, { status })
  const contentType = status >= 400 ? 'application/problem+json' : 'application/json'
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': contentType } })
}

function requestKey(input: RequestInfo | URL, init?: RequestInit): string {
  const url = input instanceof Request ? input.url : input.toString()
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  const { pathname, search } = new URL(url, 'http://localhost')
  return `${method} ${pathname}${search}`
}

export function mockFetch(routes: FetchRoutes) {
  const unmatchedRequests: string[] = []
  const answeredCount: Record<string, number> = {}
  const nextResponse = (key: string, route: MockResponse | MockResponse[]): MockResponse => {
    if (!Array.isArray(route)) return route
    const index = Math.min(answeredCount[key] ?? 0, route.length - 1)
    answeredCount[key] = (answeredCount[key] ?? 0) + 1
    return route[index]
  }
  const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
    const key = requestKey(input, init)
    const route = routes[key]
    if (!route || (Array.isArray(route) && route.length === 0)) {
      unmatchedRequests.push(key)
      throw new Error(`Unmocked request: ${key}`)
    }
    return toResponse(nextResponse(key, route))
  })

  vi.stubGlobal('fetch', fetchMock)
  onTestFinished(() => {
    vi.unstubAllGlobals()
    expect(unmatchedRequests, 'unmocked requests').toEqual([])
  })

  return {
    fetchMock,
    calls: (key: string) => fetchMock.mock.calls.filter(([input, init]) => requestKey(input, init) === key),
  }
}

export function sentJson(call: Parameters<typeof fetch>): unknown {
  const body = call[1]?.body
  return typeof body === 'string' ? JSON.parse(body) : undefined
}
