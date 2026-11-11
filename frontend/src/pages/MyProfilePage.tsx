import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/api/queryKeys'
import { getMyProfile } from '@/api/users'
import { useSession } from '@/auth/session'
import { ApiErrorState } from '@/components/ApiErrorState'
import { useTopbar } from '@/components/AppFrame'
import { LoadingList } from '@/components/LoadingList'
import { ProfileView } from '@/components/ProfileView'
import { displayNameOf } from '@/components/userName'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.profile

export function MyProfilePage() {
  const { data: session } = useSession()
  const profileQuery = useQuery({ queryKey: queryKeys.myProfile, queryFn: getMyProfile })
  useTopbar({ title: labels.title })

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
  return <ProfileView profile={profileQuery.data} displayName={displayNameOf(session)} showHandle showUploadBan />
}
