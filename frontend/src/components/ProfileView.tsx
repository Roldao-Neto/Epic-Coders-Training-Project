import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/api/queryKeys'
import { getTeam } from '@/api/teams'
import type { UserProfile } from '@/api/types'
import { TeamBadge, UploadBanBadge } from '@/components/Badges'
import { formatDate } from '@/components/format'
import { gap } from '@/components/gap'
import { KpiGrid } from '@/components/KpiGrid'
import { ProfileQuestionLists } from '@/components/ProfileQuestionLists'
import { retryUnlessNotFound } from '@/components/retryUnlessNotFound'
import { initialsOf } from '@/components/userName'
import { VerdictChart } from '@/components/VerdictChart'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.profile

type ProfileViewProps = {
  profile: UserProfile
  displayName: string
  showHandle: boolean
  showUploadBan: boolean
}

export function ProfileView({ profile, displayName, showHandle, showUploadBan }: ProfileViewProps) {
  return (
    <>
      <div className="ec-card ec-row ec-wrap" style={{ ...gap(16), marginBottom: 24 }}>
        <span className="ec-avatar ec-avatar--lg" aria-hidden="true">
          {initialsOf(displayName)}
        </span>
        <div className="ec-grow ec-stack" style={gap(4)}>
          <h1 className="ec-h1 app-profile-name">{displayName}</h1>
          <div className="ec-row ec-wrap" style={gap(8)}>
            {showHandle && <span className="ec-mono ec-muted">@{profile.username}</span>}
            <span className="ec-mono ec-subtle">{labels.createdOn(formatDate(profile.creationDate))}</span>
          </div>
          <ProfileBadges teamId={profile.teamId} showUploadBan={showUploadBan && profile.isBannedFromVideos} />
        </div>
      </div>
      <div className="ec-grid-main app-profile-grid">
        <div className="ec-stack" style={gap(16)}>
          <KpiGrid
            kpis={[
              { label: labels.attempts, value: String(profile.metrics.attempts) },
              { label: labels.solved, value: String(profile.solved.length) },
              { label: labels.onlyTried, value: String(profile.tried.length) },
            ]}
          />
          <VerdictChart title={labels.chartTitle} metric={profile.metrics} />
        </div>
        <div>
          <ProfileQuestionLists profile={profile} />
        </div>
      </div>
    </>
  )
}

type ProfileBadgesProps = { teamId: number | null; showUploadBan: boolean }

function ProfileBadges({ teamId, showUploadBan }: ProfileBadgesProps) {
  const teamQuery = useQuery({
    queryKey: queryKeys.team(teamId ?? 0),
    queryFn: () => getTeam(teamId!),
    enabled: teamId !== null,
    retry: retryUnlessNotFound,
  })
  const team = teamId !== null ? teamQuery.data : undefined
  if (!team && !showUploadBan) return null
  return (
    <div className="ec-row ec-wrap" style={gap(8)}>
      {team && <TeamBadge team={team} />}
      {showUploadBan && <UploadBanBadge />}
    </div>
  )
}
