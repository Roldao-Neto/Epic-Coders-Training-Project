import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useNavigate } from 'react-router'
import { ApiError } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'
import { createTeam, joinTeam, listTeams, teamMaxMembers } from '@/api/teams'
import type { Me, Team } from '@/api/types'
import { useSession } from '@/auth/session'
import { ApiErrorState } from '@/components/ApiErrorState'
import { CommunityCard, CommunityCardGrid, JoinButton } from '@/components/CommunityCard'
import { gap } from '@/components/gap'
import { Icon } from '@/components/Icon'
import { LoadingList } from '@/components/LoadingList'
import { MemberBadge } from '@/components/MemberBadges'
import { isMember } from '@/components/members'
import { MemberSlots } from '@/components/MemberSlots'
import { NameDialog } from '@/components/NameDialog'
import { PageState } from '@/components/PageState'
import { useToast } from '@/components/useToast'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.teams

const teamPath = (id: number) => `/times/${id}`

export function TeamsPage() {
  const { data: session } = useSession()
  const teamsQuery = useQuery({ queryKey: queryKeys.teams, queryFn: listTeams })
  const [createOpen, setCreateOpen] = useState(false)
  const alertId = useId()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()

  const createMutation = useMutation({
    mutationFn: createTeam,
    onSuccess: (team) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.teams, exact: true })
      queryClient.setQueryData(queryKeys.team(team.id), team)
      toast.success(ptBR.toasts.teamCreated, team.name)
      void navigate(teamPath(team.id))
    },
  })

  const joinMutation = useMutation({
    mutationFn: joinTeam,
    onSuccess: (joined) => {
      queryClient.setQueryData<Team[]>(queryKeys.teams, (teams) =>
        teams?.map((team) => (team.id === joined.id ? joined : team)),
      )
      queryClient.setQueryData(queryKeys.team(joined.id), joined)
      toast.success(ptBR.toasts.teamJoined, joined.name)
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.teams, exact: true })
      }
      toast.error(ptBR.toasts.joinFailed, error)
    },
  })

  function changeCreateOpen(open: boolean) {
    setCreateOpen(open)
    if (!open) createMutation.reset()
  }

  if (!session) return null
  const isAdmin = session.role === 'admin'
  const teams = teamsQuery.data ?? []
  const ownTeam = teams.find((team) => isMember(team.members, session.id))

  return (
    <>
      <div className="ec-page-head">
        <div className="ec-grow">
          <h1 className="ec-h1">{labels.title}</h1>
          <p className="ec-lead">{labels.lead}</p>
        </div>
        {!isAdmin && (
          <div className="ec-row ec-wrap ec-actions" style={gap(8)}>
            <button
              className="ec-btn ec-btn--primary"
              type="button"
              disabled={teamsQuery.isPending || ownTeam !== undefined}
              aria-describedby={ownTeam ? alertId : undefined}
              onClick={() => setCreateOpen(true)}
            >
              <Icon name="plus" />
              <span>{labels.create}</span>
            </button>
          </div>
        )}
      </div>
      {ownTeam && (
        <div className="ec-alert ec-b-info" role="note" id={alertId}>
          <Icon name="info" />
          <div className="ec-alert__msg">
            {labels.alreadyInTeamBefore}
            <strong>{ownTeam.name}</strong>
            {labels.alreadyInTeamAfter}
          </div>
        </div>
      )}
      {teamsQuery.isPending ? (
        <LoadingList />
      ) : teamsQuery.isError ? (
        <ApiErrorState error={teamsQuery.error} onRetry={() => void teamsQuery.refetch()} />
      ) : teams.length === 0 ? (
        <PageState variant="empty" title={labels.empty.title} text={labels.empty.text} />
      ) : (
        <CommunityCardGrid marginTop={16}>
          {teams.map((team) => (
            <TeamCard
              key={team.id}
              team={team}
              session={session}
              userHasTeam={ownTeam !== undefined}
              joining={joinMutation.isPending && joinMutation.variables === team.id}
              onJoin={() => joinMutation.mutate(team.id)}
            />
          ))}
        </CommunityCardGrid>
      )}
      <NameDialog
        open={createOpen}
        onOpenChange={changeCreateOpen}
        labels={ptBR.dialogs.createTeam}
        confirmIcon="plus"
        onSubmit={(name) => createMutation.mutate(name)}
        pending={createMutation.isPending}
        error={createMutation.error}
      />
    </>
  )
}

type TeamCardProps = {
  team: Team
  session: Me
  userHasTeam: boolean
  joining: boolean
  onJoin: () => void
}

function TeamCard({ team, session, userHasTeam, joining, onJoin }: TeamCardProps) {
  const memberCount = team.members.length
  return (
    <CommunityCard
      name={team.name}
      to={teamPath(team.id)}
      action={
        <TeamCardAction
          team={team}
          session={session}
          userHasTeam={userHasTeam}
          joining={joining}
          onJoin={onJoin}
        />
      }
    >
      <span className="ec-row" style={gap(8)}>
        <span className="ec-meter" aria-hidden="true">
          {Array.from({ length: teamMaxMembers }, (_, index) => (
            <i key={index} className={index < memberCount ? 'on' : ''} />
          ))}
        </span>
        <span className="ec-mono ec-muted">{labels.memberCount(memberCount, teamMaxMembers)}</span>
      </span>
      <MemberSlots members={team.members} managerId={team.managerId} capacity={teamMaxMembers} />
    </CommunityCard>
  )
}

function TeamCardAction({ team, session, userHasTeam, joining, onJoin }: TeamCardProps) {
  if (session.role === 'admin') return null
  if (isMember(team.members, session.id)) return <MemberBadge kind="team" />
  if (userHasTeam) return null
  if (team.members.length >= teamMaxMembers) {
    return (
      <button className="ec-btn ec-btn--secondary ec-btn--sm" type="button" disabled>
        <span>{labels.full}</span>
      </button>
    )
  }
  return <JoinButton label={labels.join} joining={joining} onJoin={onJoin} />
}
