import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import type { Role } from '@/api/types'
import { useSession } from '@/auth/session'
import { ApiErrorState } from '@/components/ApiErrorState'
import { LoadingList } from '@/components/LoadingList'
import { loginRedirectPath } from '@/components/navigation'
import { PageState } from '@/components/PageState'

type RequireSessionProps = {
  roles?: Role[]
  children: ReactNode
}

export function RequireSession({ roles, children }: RequireSessionProps) {
  const { data: session, isPending, isError, error, refetch } = useSession()
  const location = useLocation()

  if (isPending) return <LoadingList />
  if (isError) return <ApiErrorState headingLevel={1} error={error} onRetry={() => void refetch()} />
  if (session === null) return <Navigate replace to={loginRedirectPath(location.pathname + location.search)} />
  if (roles && !roles.includes(session.role)) return <PageState headingLevel={1} variant="forbidden" />
  return children
}
