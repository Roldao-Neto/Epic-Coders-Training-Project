import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ApiError } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'
import { createStudyGroup, joinStudyGroup, listStudyGroups } from '@/api/studyGroups'
import type { Me, StudyGroup } from '@/api/types'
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
import { Tabs, type TabItem } from '@/components/Tabs'
import { useToast } from '@/components/useToast'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.groups
const cardMemberLimit = 4

const groupPath = (id: number) => `/grupos/${id}`

export function StudyGroupsPage() {
  const { data: session } = useSession()
  const groupsQuery = useQuery({ queryKey: queryKeys.studyGroups, queryFn: listStudyGroups })
  const [createOpen, setCreateOpen] = useState(false)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()

  const createMutation = useMutation({
    mutationFn: createStudyGroup,
    onSuccess: (group) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.studyGroups, exact: true })
      queryClient.setQueryData(queryKeys.studyGroup(group.id), group)
      toast.success(ptBR.toasts.groupCreated, group.name)
      void navigate(groupPath(group.id))
    },
  })

  const joinMutation = useMutation({
    mutationFn: joinStudyGroup,
    onSuccess: (joined) => {
      queryClient.setQueryData<StudyGroup[]>(queryKeys.studyGroups, (groups) =>
        groups?.map((group) => (group.id === joined.id ? joined : group)),
      )
      queryClient.setQueryData(queryKeys.studyGroup(joined.id), joined)
      toast.success(ptBR.toasts.groupJoined, joined.name)
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.studyGroups, exact: true })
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

  return (
    <>
      <div className="ec-page-head">
        <div className="ec-grow">
          <h1 className="ec-h1">{labels.title}</h1>
          <p className="ec-lead">{labels.lead}</p>
        </div>
        {!isAdmin && (
          <div className="ec-row ec-wrap ec-actions" style={gap(8)}>
            <button className="ec-btn ec-btn--primary" type="button" onClick={() => setCreateOpen(true)}>
              <Icon name="plus" />
              <span>{labels.create}</span>
            </button>
          </div>
        )}
      </div>
      {groupsQuery.isPending ? (
        <LoadingList />
      ) : groupsQuery.isError ? (
        <ApiErrorState error={groupsQuery.error} onRetry={() => void groupsQuery.refetch()} />
      ) : (
        <GroupTabs
          groups={groupsQuery.data}
          session={session}
          joiningId={joinMutation.isPending ? joinMutation.variables : undefined}
          onJoin={(id) => joinMutation.mutate(id)}
        />
      )}
      <NameDialog
        open={createOpen}
        onOpenChange={changeCreateOpen}
        labels={ptBR.dialogs.createGroup}
        confirmIcon="plus"
        onSubmit={(name) => createMutation.mutate(name)}
        pending={createMutation.isPending}
        error={createMutation.error}
      />
    </>
  )
}

type GroupTabsProps = {
  groups: StudyGroup[]
  session: Me
  joiningId: number | undefined
  onJoin: (id: number) => void
}

type EmptyText = { title: string; text: string }

function GroupTabs({ groups, session, joiningId, onJoin }: GroupTabsProps) {
  function groupGrid(shown: StudyGroup[], empty: EmptyText) {
    if (shown.length === 0) return <PageState variant="empty" title={empty.title} text={empty.text} />
    return (
      <CommunityCardGrid>
        {shown.map((group) => (
          <GroupCard
            key={group.id}
            group={group}
            session={session}
            joining={joiningId === group.id}
            onJoin={() => onJoin(group.id)}
          />
        ))}
      </CommunityCardGrid>
    )
  }

  const items: TabItem[] = [
    { value: 'all', label: labels.tabAll, count: groups.length, content: groupGrid(groups, labels.empty) },
  ]
  if (session.role !== 'admin') {
    const ownGroups = groups.filter((group) => isMember(group.members, session.id))
    items.push({
      value: 'mine',
      label: labels.tabMine,
      count: ownGroups.length,
      content: groupGrid(ownGroups, labels.emptyMine),
    })
  }
  return <Tabs label={labels.tabsLabel} items={items} />
}

type GroupCardProps = {
  group: StudyGroup
  session: Me
  joining: boolean
  onJoin: () => void
}

function GroupCard({ group, session, joining, onJoin }: GroupCardProps) {
  return (
    <CommunityCard
      name={group.name}
      to={groupPath(group.id)}
      action={<GroupCardAction group={group} session={session} joining={joining} onJoin={onJoin} />}
    >
      <span className="ec-mono ec-muted">{ptBR.members.count(group.members.length)}</span>
      <MemberSlots members={group.members} managerId={group.managerId} limit={cardMemberLimit} />
    </CommunityCard>
  )
}

function GroupCardAction({ group, session, joining, onJoin }: GroupCardProps) {
  if (session.role === 'admin') return null
  if (isMember(group.members, session.id)) return <MemberBadge kind="group" />
  return <JoinButton label={labels.join} joining={joining} onJoin={onJoin} />
}
