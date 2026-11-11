import { ApiError } from '@/api/http'

export const retryUnlessNotFound = (failureCount: number, error: unknown) =>
  !(error instanceof ApiError && error.status === 404) && failureCount < 3
