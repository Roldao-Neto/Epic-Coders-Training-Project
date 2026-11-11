import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getMe, logout } from '@/api/auth'
import { ApiError } from '@/api/http'
import type { Me } from '@/api/types'

export const sessionQueryKey = ['session'] as const

function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401
}

async function getSessionOrNull(): Promise<Me | null> {
  try {
    return await getMe()
  } catch (error) {
    if (isUnauthorized(error)) return null
    throw error
  }
}

async function logoutIgnoringExpiredSession(): Promise<void> {
  try {
    await logout()
  } catch (error) {
    if (!isUnauthorized(error)) throw error
  }
}

export function useSession() {
  return useQuery({ queryKey: sessionQueryKey, queryFn: getSessionOrNull, retry: false })
}

export function useLogout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: logoutIgnoringExpiredSession,
    onSuccess: () => queryClient.setQueryData<Me | null>(sessionQueryKey, null),
  })
}
