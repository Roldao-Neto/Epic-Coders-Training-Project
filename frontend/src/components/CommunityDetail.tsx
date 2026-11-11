import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '@/api/http'
import type { Me, Member } from '@/api/types'
import { useSession } from '@/auth/session'
import { useTopbar } from '@/components/AppFrame'
import { ApiErrorState } from '@/components/ApiErrorState'
import { DisbandDialog, type CommunityKind } from '@/components/DisbandDialog'
import { gap } from '@/components/gap'
import { Icon, type IconName } from '@/components/Icon'
import { LoadingList } from '@/components/LoadingList'
import { MemberList } from '@/components/MemberList'
import { isMember } from '@/components/members'
import { NameDialog } from '@/components/NameDialog'
import { PageState } from '@/components/PageState'
import { retryUnlessNotFound } from '@/components/retryUnlessNotFound'
import { TransferManagerDialog } from '@/components/TransferManagerDialog'
import { useToast } from '@/components/useToast'
import { ptBR } from '@/i18n/pt-BR'

export type Community = { id: number; name: string; managerId: number; members: Member[] }

function parseCommunityId(raw: string | undefined): number | null {
  const id = Number(raw)
  return Number.isInteger(id) && id > 0 ? id : null
}

type CommunityDetailLoaderProps<T extends Community> = {
  queryKey: (id: number) => QueryKey
  fetchCommunity: (id: number) => Promise<T>
  fallbackTitle: string
  listPath: string
  children: (community: T, session: Me) => ReactNode
}

export function CommunityDetailLoader<T extends Community>({
  queryKey,
  fetchCommunity,
  fallbackTitle,
  listPath,
  children,
}: CommunityDetailLoaderProps<T>) {
  const communityId = parseCommunityId(useParams().id)
  const { data: session } = useSession()
  const communityQuery = useQuery({
    queryKey: queryKey(communityId ?? 0),
    queryFn: () => fetchCommunity(communityId ?? 0),
    enabled: communityId !== null,
    retry: retryUnlessNotFound,
  })
  useTopbar({ title: communityQuery.data?.name ?? fallbackTitle, backTo: listPath })

  if (communityId === null) return <PageState headingLevel={1} variant="notFound" />
  if (!session) return null
  if (communityQuery.isPending) return <LoadingList />
  if (communityQuery.isError) {
    return (
      <ApiErrorState headingLevel={1} error={communityQuery.error} onRetry={() => void communityQuery.refetch()} />
    )
  }
  return children(communityQuery.data, session)
}

type CommunityHeaderProps = {
  listLabel: string
  listPath: string
  name: string
  lead: ReactNode
  actions: ReactNode
}

export function CommunityHeader({ listLabel, listPath, name, lead, actions }: CommunityHeaderProps) {
  return (
    <div className="ec-page-head">
      <div className="ec-grow">
        <nav className="ec-crumbs" aria-label={ptBR.breadcrumbs.label}>
          <Link to={listPath}>{listLabel}</Link>
          <Icon name="chevronRight" />
          <span aria-current="page">{name}</span>
        </nav>
        <h1 className="ec-h1">{name}</h1>
        <p className="ec-lead">{lead}</p>
      </div>
      {actions}
    </div>
  )
}

type CommunityMembersProps = {
  community: Community
  countLabel: string
  metaOf?: (member: Member) => string | undefined
  linkTo?: (member: Member) => string
}

export function CommunityMembers({ community, countLabel, metaOf, linkTo }: CommunityMembersProps) {
  return (
    <section className="ec-stack" style={gap(12)}>
      <div className="ec-row ec-between">
        <h2 className="ec-h2">{ptBR.members.title}</h2>
        <span className="ec-mono ec-muted">{countLabel}</span>
      </div>
      <MemberList members={community.members} managerId={community.managerId} metaOf={metaOf} linkTo={linkTo} />
    </section>
  )
}

export type CommunityActionsConfig<T extends Community> = {
  kind: CommunityKind
  listPath: string
  listKey: QueryKey
  detailKey: (id: number) => QueryKey
  rename: (id: number, name: string) => Promise<T>
  transfer: (id: number, userId: number) => Promise<T>
  disband: (id: number) => Promise<void>
  join: (id: number) => Promise<T>
  leave: (id: number) => Promise<void>
}

const kindLabels = {
  team: {
    actions: ptBR.teams,
    renameDialog: ptBR.dialogs.renameTeam,
    transferText: ptBR.dialogs.transfer.teamText,
    toasts: {
      renamed: ptBR.toasts.teamRenamed,
      disbanded: ptBR.toasts.teamDisbanded,
      left: ptBR.toasts.teamLeft,
      joined: ptBR.toasts.teamJoined,
    },
  },
  group: {
    actions: ptBR.groups,
    renameDialog: ptBR.dialogs.renameGroup,
    transferText: ptBR.dialogs.transfer.groupText,
    toasts: {
      renamed: ptBR.toasts.groupRenamed,
      disbanded: ptBR.toasts.groupDisbanded,
      left: ptBR.toasts.groupLeft,
      joined: ptBR.toasts.groupJoined,
    },
  },
}

type OpenDialog = 'rename' | 'transfer' | 'disband' | null

type CommunityActionsProps<T extends Community> = {
  community: T
  session: Me
  config: CommunityActionsConfig<T>
  canJoin: boolean
}

export function CommunityActions<T extends Community>({
  community,
  session,
  config,
  canJoin,
}: CommunityActionsProps<T>) {
  const [openDialog, setOpenDialog] = useState<OpenDialog>(null)
  const aloneHintId = useId()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  const { actions: labels, renameDialog, transferText, toasts } = kindLabels[config.kind]
  const disbanded = useRef(false)
  const { detailKey } = config
  const communityId = community.id

  useEffect(
    () => () => {
      if (disbanded.current) queryClient.removeQueries({ queryKey: detailKey(communityId) })
    },
    [queryClient, detailKey, communityId],
  )

  function showUpdated(updated: T) {
    queryClient.setQueryData(config.detailKey(community.id), updated)
    void queryClient.invalidateQueries({ queryKey: config.listKey, exact: true })
  }

  function leavePage(toastTitle: string) {
    void queryClient.invalidateQueries({ queryKey: config.listKey, exact: true, refetchType: 'none' })
    toast.success(toastTitle, community.name)
    void navigate(config.listPath)
  }

  function refreshAfterJoinConflict(error: Error) {
    if (!(error instanceof ApiError) || error.status !== 409) return
    void queryClient.invalidateQueries({ queryKey: config.listKey, exact: true })
    void queryClient.invalidateQueries({ queryKey: config.detailKey(community.id), exact: true })
  }

  const renameMutation = useMutation({
    mutationFn: (name: string) => config.rename(community.id, name),
    onSuccess: (renamed) => {
      showUpdated(renamed)
      setOpenDialog(null)
      toast.success(toasts.renamed, renamed.name)
    },
  })

  const transferMutation = useMutation({
    mutationFn: (userId: number) => config.transfer(community.id, userId),
    onSuccess: (transferred) => {
      showUpdated(transferred)
      setOpenDialog(null)
      const newManager = transferred.members.find((member) => member.id === transferred.managerId)
      toast.success(ptBR.toasts.managerTransferred, newManager?.username)
    },
  })

  const disbandMutation = useMutation({
    mutationFn: () => config.disband(community.id),
    onSuccess: () => {
      disbanded.current = true
      leavePage(toasts.disbanded)
    },
  })

  const leaveMutation = useMutation({
    mutationFn: () => config.leave(community.id),
    onSuccess: () => leavePage(toasts.left),
    onError: (error) => toast.error(ptBR.toasts.leaveFailed, error),
  })

  const joinMutation = useMutation({
    mutationFn: () => config.join(community.id),
    onSuccess: (joined) => {
      showUpdated(joined)
      toast.success(toasts.joined, joined.name)
    },
    onError: (error) => {
      refreshAfterJoinConflict(error)
      toast.error(ptBR.toasts.joinFailed, error)
    },
  })

  const dialogMutations = { rename: renameMutation, transfer: transferMutation, disband: disbandMutation }

  function changeDialog(dialog: Exclude<OpenDialog, null>, open: boolean) {
    setOpenDialog(open ? dialog : null)
    if (!open) dialogMutations[dialog].reset()
  }

  if (session.role !== 'user') return null

  if (community.managerId === session.id) {
    const isAlone = community.members.length === 1
    return (
      <div className="ec-row ec-wrap ec-actions" style={gap(8)}>
        <ActionButton icon="rename" label={labels.rename} onClick={() => setOpenDialog('rename')} />
        <ActionButton
          icon="transfer"
          label={labels.transfer}
          disabled={isAlone}
          describedBy={isAlone ? aloneHintId : undefined}
          onClick={() => setOpenDialog('transfer')}
        />
        <ActionButton
          icon="trash"
          label={labels.disband}
          tone="ec-btn--danger-quiet"
          onClick={() => setOpenDialog('disband')}
        />
        {isAlone && (
          <span className="ec-hint basis-full" id={aloneHintId}>
            {labels.transferAloneHint}
          </span>
        )}
        <NameDialog
          open={openDialog === 'rename'}
          onOpenChange={(open) => changeDialog('rename', open)}
          labels={renameDialog}
          initialName={community.name}
          onSubmit={(name) => renameMutation.mutate(name)}
          pending={renameMutation.isPending}
          error={renameMutation.error}
        />
        <TransferManagerDialog
          open={openDialog === 'transfer'}
          onOpenChange={(open) => changeDialog('transfer', open)}
          description={transferText}
          members={community.members}
          managerId={community.managerId}
          onSubmit={(userId) => transferMutation.mutate(userId)}
          pending={transferMutation.isPending}
          error={transferMutation.error}
        />
        <DisbandDialog
          open={openDialog === 'disband'}
          onOpenChange={(open) => changeDialog('disband', open)}
          kind={config.kind}
          name={community.name}
          memberCount={community.members.length}
          onSubmit={() => disbandMutation.mutate()}
          pending={disbandMutation.isPending}
          error={disbandMutation.error}
        />
      </div>
    )
  }

  if (isMember(community.members, session.id)) {
    return (
      <div className="ec-row ec-wrap ec-actions" style={gap(8)}>
        <ActionButton
          icon="logout"
          label={labels.leave}
          pending={leaveMutation.isPending}
          onClick={() => leaveMutation.mutate()}
        />
      </div>
    )
  }

  if (!canJoin) return null
  return (
    <div className="ec-row ec-wrap ec-actions" style={gap(8)}>
      <ActionButton
        icon="join"
        label={labels.join}
        pending={joinMutation.isPending}
        onClick={() => joinMutation.mutate()}
      />
    </div>
  )
}

type ActionButtonProps = {
  icon: IconName
  label: string
  tone?: string
  disabled?: boolean
  describedBy?: string
  pending?: boolean
  onClick: () => void
}

function ActionButton({
  icon,
  label,
  tone = 'ec-btn--secondary',
  disabled,
  describedBy,
  pending = false,
  onClick,
}: ActionButtonProps) {
  return (
    <button
      className={`ec-btn ${tone}`}
      type="button"
      disabled={disabled}
      aria-describedby={describedBy}
      aria-busy={pending || undefined}
      onClick={pending ? undefined : onClick}
    >
      <Icon name={pending ? 'loader' : icon} spin={pending} />
      <span>{label}</span>
    </button>
  )
}
