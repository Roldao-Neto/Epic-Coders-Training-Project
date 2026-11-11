import { apiFetch } from './http'
import type { Me } from './types'

const loginPath = '/api/auth/login'

export function getMe(): Promise<Me> {
  return apiFetch<Me>('/api/auth/me')
}

export function logout(): Promise<void> {
  return apiFetch<void>('/api/auth/logout', { method: 'POST' })
}

const returnUrlMaxLength = 2048
// eslint-disable-next-line no-control-regex
const backslashControlOrWhitespace = /[\\\u0000-\u001f\u007f-\u009f\s]/

export function isSafeReturnUrl(returnUrl: string | null | undefined): returnUrl is string {
  if (!returnUrl || returnUrl.length > returnUrlMaxLength) return false
  if (!returnUrl.startsWith('/') || returnUrl.startsWith('//')) return false
  if (backslashControlOrWhitespace.test(returnUrl)) return false
  return new URL(returnUrl, window.location.origin).origin === window.location.origin
}

export function loginUrl(returnUrl?: string | null): string {
  return isSafeReturnUrl(returnUrl)
    ? `${loginPath}?returnUrl=${encodeURIComponent(returnUrl)}`
    : loginPath
}
