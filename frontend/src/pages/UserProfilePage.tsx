import { useQuery } from '@tanstack/react-query'
import { Navigate, useParams } from 'react-router'
import { queryKeys } from '@/api/queryKeys'
import { getUser } from '@/api/users'
import { useSession } from '@/auth/session'
import { ApiErrorState } from '@/components/ApiErrorState'
import { useTopbar } from '@/components/AppFrame'
import { parseRouteId } from '@/components/authorship'
import { LoadingList } from '@/components/LoadingList'
import { PageState } from '@/components/PageState'
import { myProfilePath } from '@/components/paths'
import { ProfileView } from '@/components/ProfileView'
import { retryUnlessNotFound } from '@/components/retryUnlessNotFound'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.profile

export function UserProfilePage() {
  const userId = parseRouteId(useParams().id)
  const { data: session } = useSession()
  const isOwnProfile = session != null && userId === session.id
  const profileQuery = useQuery({
    queryKey: queryKeys.user(userId ?? 0),
    queryFn: () => getUser(userId ?? 0),
    retry: retryUnlessNotFound,
    enabled: userId !== null && session != null && !isOwnProfile,
  })
  useTopbar({ title: profileQuery.data?.username ?? labels.userTitle })

  if (userId === null) return <PageState headingLevel={1} variant="notFound" />
  if (isOwnProfile) return <Navigate replace to={myProfilePath} />
  if (profileQuery.isPending || !session) return <LoadingList />
  if (profileQuery.isError)
    return (
      <ApiErrorState
        headingLevel={1}
        error={profileQuery.error}
        title={labels.loadError}
        onRetry={() => void profileQuery.refetch()}
      />
    )
  const profile = profileQuery.data
  return (
    <ProfileView
      profile={profile}
      displayName={profile.username}
      showHandle={false}
      showUploadBan={session.role === 'admin'}
    />
  )
}
