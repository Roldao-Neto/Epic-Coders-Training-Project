export class ApiError extends Error {
  readonly status: number
  readonly title: string
  readonly detail: string | null

  constructor(status: number, title: string, detail: string | null) {
    super(detail ?? title)
    this.name = 'ApiError'
    this.status = status
    this.title = title
    this.detail = detail
  }
}

export type ApiRequestInit = Omit<RequestInit, 'body'> & { json?: unknown }

type ProblemDetails = { title?: unknown; detail?: unknown }

async function readProblem(response: Response): Promise<ProblemDetails | null> {
  try {
    const body: unknown = await response.json()
    return typeof body === 'object' && body !== null ? (body as ProblemDetails) : null
  } catch {
    return null
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const problem = await readProblem(response)
  const fallbackTitle = response.statusText || `HTTP ${response.status}`
  const title = typeof problem?.title === 'string' ? problem.title : fallbackTitle
  const detail = typeof problem?.detail === 'string' ? problem.detail : null
  return new ApiError(response.status, title, detail)
}

export async function apiFetch<T>(path: string, init: ApiRequestInit = {}): Promise<T> {
  const { json, headers, ...rest } = init
  const requestHeaders = new Headers(headers)
  requestHeaders.set('Accept', 'application/json')
  if (json !== undefined) requestHeaders.set('Content-Type', 'application/json')

  const response = await fetch(path, {
    ...rest,
    credentials: 'same-origin',
    headers: requestHeaders,
    body: json === undefined ? undefined : JSON.stringify(json),
  })

  if (!response.ok) throw await toApiError(response)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export function apiErrorMessage(error: unknown): string | undefined {
  if (error instanceof ApiError) return error.detail ?? error.title
  if (error instanceof Error) return error.message
  return undefined
}
