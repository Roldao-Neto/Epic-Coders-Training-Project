import { useQueries, useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/api/queryKeys'
import {
  disbandTeam,
  getTeam,
  getTeamMetrics,
  joinTeam,
  leaveTeam,
  listTeams,
  renameTeam,
  teamMaxMembers,
  transferTeamManager,
} from '@/api/teams'
import type { Me, Member, Team } from '@/api/types'
import { getUser } from '@/api/users'
import { ApiErrorState } from '@/components/ApiErrorState'
import {
  CommunityActions,
  CommunityDetailLoader,
  CommunityHeader,
  CommunityMembers,
  type CommunityActionsConfig,
} from '@/components/CommunityDetail'
import { formatDate } from '@/components/format'
import { gap } from '@/components/gap'
import { LoadingList } from '@/components/LoadingList'
import { isMember } from '@/components/members'
import { MetricKpis } from '@/components/MetricKpis'
import { profilePathFor, teamsPath } from '@/components/paths'
import { retryUnlessNotFound } from '@/components/retryUnlessNotFound'
import { VerdictChart } from '@/components/VerdictChart'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.teams

const teamActionsConfig: CommunityActionsConfig<Team> = {
  kind: 'team',
  listPath: teamsPath,
  listKey: queryKeys.teams,
  detailKey: queryKeys.team,
  rename: renameTeam,
  transfer: transferTeamManager,
  disband: disbandTeam,
  join: joinTeam,
  leave: leaveTeam,
}

export function TeamDetailPage() {
  return (
    <CommunityDetailLoader
      queryKey={queryKeys.team}
      fetchCommunity={getTeam}
      fallbackTitle={labels.title}
      listPath={teamsPath}
    >
      {(team, session) => <TeamDetail team={team} session={session} />}
    </CommunityDetailLoader>
  )
}

type TeamDetailProps = { team: Team; session: Me }

function TeamDetail({ team, session }: TeamDetailProps) {
  const isManager = team.managerId === session.id
  const canJoin = useCanJoinTeam(team, session)
  return (
    <>
      <CommunityHeader
        listLabel={labels.title}
        listPath={teamsPath}
        name={team.name}
        lead={
          <>
            {labels.createdOn(formatDate(team.creationDate))}
            {isManager && labels.managedByYou}
          </>
        }
        actions={<CommunityActions community={team} session={session} config={teamActionsConfig} canJoin={canJoin} />}
      />
      <div className="ec-grid-main">
        <TeamMetrics teamId={team.id} />
        <TeamMembers team={team} session={session} />
      </div>
    </>
  )
}

function useCanJoinTeam(team: Team, session: Me): boolean {
  const isOutsiderUser = session.role === 'user' && !isMember(team.members, session.id)
  const teamsQuery = useQuery({ queryKey: queryKeys.teams, queryFn: listTeams, enabled: isOutsiderUser })
  const userHasTeam = teamsQuery.data?.some((listed) => isMember(listed.members, session.id))
  return isOutsiderUser && userHasTeam === false && team.members.length < teamMaxMembers
}

function TeamMetrics({ teamId }: { teamId: number }) {
  const metricsQuery = useQuery({
    queryKey: queryKeys.teamMetrics(teamId),
    queryFn: () => getTeamMetrics(teamId),
  })
  return (
    <div className="ec-stack" style={gap(16)}>
      {metricsQuery.isPending ? (
        <LoadingList />
      ) : metricsQuery.isError ? (
        <ApiErrorState error={metricsQuery.error} onRetry={() => void metricsQuery.refetch()} />
      ) : (
        <>
          <MetricKpis metric={metricsQuery.data} />
          <VerdictChart title={labels.metricsTitle} metric={metricsQuery.data} />
        </>
      )}
    </div>
  )
}

function TeamMembers({ team, session }: TeamDetailProps) {
  const solvedCounts = useQueries({
    queries: team.members.map((member) => ({
      queryKey: queryKeys.user(member.id),
      queryFn: () => getUser(member.id),
      retry: retryUnlessNotFound,
    })),
    combine: (results) =>
      new Map(team.members.map((member, index) => [member.id, results[index]?.data?.solved.length])),
  })

  function solvedMeta(member: Member) {
    const solved = solvedCounts.get(member.id)
    return solved === undefined ? undefined : ptBR.members.solved(solved)
  }

  return (
    <CommunityMembers
      community={team}
      countLabel={labels.slots(team.members.length, teamMaxMembers)}
      metaOf={solvedMeta}
      linkTo={(member) => profilePathFor(session, member.id)}
    />
  )
}
