import { useMutation, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { queryKeys } from '@/api/queryKeys'
import type { VideoBannedUser } from '@/api/types'
import { banFromVideos, unbanFromVideos } from '@/api/users'
import { ApiErrorState } from '@/components/ApiErrorState'
import { BannedBadge } from '@/components/Badges'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { formatDate } from '@/components/format'
import { Icon } from '@/components/Icon'
import { LoadingList } from '@/components/LoadingList'
import { PageState } from '@/components/PageState'
import { profilePath } from '@/components/paths'
import { useToast } from '@/components/useToast'
import { initialsOf } from '@/components/userName'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.moderation
const banLabels = ptBR.dialogs.banUploader

const bannedTitleStyle = { fontSize: 14 }

function useRefreshVideoBans() {
  const queryClient = useQueryClient()
  return (userId: number) => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.videoBans, exact: true })
    void queryClient.invalidateQueries({ queryKey: queryKeys.user(userId), exact: true })
  }
}

type BanUploaderButtonProps = { userId: number; username: string; disabled?: boolean }

export function BanUploaderButton({ userId, username, disabled }: BanUploaderButtonProps) {
  const [confirming, setConfirming] = useState(false)
  const toast = useToast()
  const refreshVideoBans = useRefreshVideoBans()
  const banMutation = useMutation({
    mutationFn: () => banFromVideos(userId),
    onSuccess: () => {
      setConfirming(false)
      toast.success(ptBR.toasts.uploaderBanned, `@${username}`)
      refreshVideoBans(userId)
    },
  })

  function closeDialog(open: boolean) {
    if (open) return
    setConfirming(false)
    banMutation.reset()
  }

  return (
    <>
      <button
        className="ec-btn ec-btn--ghost ec-btn--sm"
        type="button"
        disabled={disabled}
        onClick={() => setConfirming(true)}
      >
        <Icon name="ban" />
        <span>{labels.banUploader(username)}</span>
      </button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={closeDialog}
        title={banLabels.title(username)}
        consequence={banLabels.text}
        confirmLabel={banLabels.confirm}
        onConfirm={() => banMutation.mutate()}
        icon="ban"
        pending={banMutation.isPending}
        error={banMutation.error}
      />
    </>
  )
}

type BannedUploadersProps = { bansQuery: UseQueryResult<VideoBannedUser[]> }

export function BannedUploaders({ bansQuery }: BannedUploadersProps) {
  return (
    <section className="ec-section">
      <div className="ec-row ec-between">
        <h2 className="ec-h2">{labels.bannedTitle}</h2>
      </div>
      {bansQuery.isPending ? (
        <LoadingList />
      ) : bansQuery.isError ? (
        <ApiErrorState error={bansQuery.error} onRetry={() => void bansQuery.refetch()} />
      ) : bansQuery.data.length === 0 ? (
        <PageState variant="empty" title={labels.noBans.title} text={labels.noBans.text} />
      ) : (
        <ul className="ec-list">
          {bansQuery.data.map((bannedUser) => (
            <BannedUploaderRow key={bannedUser.id} bannedUser={bannedUser} />
          ))}
        </ul>
      )}
    </section>
  )
}

function BannedUploaderRow({ bannedUser }: { bannedUser: VideoBannedUser }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const refreshVideoBans = useRefreshVideoBans()
  const unbanMutation = useMutation({
    mutationFn: () => unbanFromVideos(bannedUser.id),
    onSuccess: () => {
      queryClient.setQueryData<VideoBannedUser[]>(queryKeys.videoBans, (bans) =>
        bans?.filter((other) => other.id !== bannedUser.id),
      )
      toast.success(ptBR.toasts.uploaderUnbanned, `@${bannedUser.username}`)
      refreshVideoBans(bannedUser.id)
    },
    onError: (error) => toast.error(ptBR.toasts.unbanFailed, error),
  })

  return (
    <li className="ec-li">
      <span className="ec-avatar" aria-hidden="true">
        {initialsOf(bannedUser.username)}
      </span>
      <span className="ec-li__body">
        <Link className="ec-li__title app-card-link" style={bannedTitleStyle} to={profilePath(bannedUser.id)}>
          @{bannedUser.username}
        </Link>
        <span className="ec-li__meta">{labels.bannedSince(formatDate(bannedUser.bannedWhen))}</span>
      </span>
      <BannedBadge />
      <button
        className="ec-btn ec-btn--secondary ec-btn--sm"
        type="button"
        disabled={unbanMutation.isPending}
        aria-busy={unbanMutation.isPending || undefined}
        aria-label={labels.unbanUser(bannedUser.username)}
        onClick={() => unbanMutation.mutate()}
      >
        {unbanMutation.isPending && <Icon name="loader" spin />}
        <span>{labels.unban}</span>
      </button>
    </li>
  )
}
