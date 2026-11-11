import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { ApiError } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'
import type { Video, VideoBannedUser } from '@/api/types'
import { listVideoBans } from '@/api/users'
import { approveVideo, listPendingVideos, placeVideo, rejectVideo } from '@/api/videos'
import { ApiErrorState } from '@/components/ApiErrorState'
import { VideoStatusBadge } from '@/components/Badges'
import { formatDuration, formatPosition } from '@/components/format'
import { gap } from '@/components/gap'
import { httpUrl } from '@/components/httpUrl'
import { Icon } from '@/components/Icon'
import { LoadingList } from '@/components/LoadingList'
import { PageState } from '@/components/PageState'
import { RejectVideoDialog } from '@/components/RejectVideoDialog'
import { settleAll } from '@/components/settleAll'
import { roadmapQuery, useRoadmapOptions, type RoadmapOption } from '@/components/roadmapTree'
import { Tabs } from '@/components/Tabs'
import { useRoadmapCache } from '@/components/useRoadmapWrites'
import { BannedUploaders, BanUploaderButton } from '@/components/VideoBans'
import { useToast } from '@/components/useToast'
import { placementsFor, siblingVideos, type PlacementSlot } from '@/components/videoPlacement'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.moderation

const atEndValue = 'end'

export function ModerationPage() {
  const pendingQuery = useQuery({ queryKey: queryKeys.pendingVideos, queryFn: listPendingVideos })
  const bansQuery = useQuery({ queryKey: queryKeys.videoBans, queryFn: listVideoBans })
  const { options } = useRoadmapOptions()

  return (
    <>
      <div className="ec-page-head">
        <div className="ec-grow">
          <h1 className="ec-h1">{labels.title}</h1>
          <p className="ec-lead">{labels.lead}</p>
        </div>
      </div>
      {pendingQuery.isPending ? (
        <LoadingList />
      ) : pendingQuery.isError ? (
        <ApiErrorState error={pendingQuery.error} onRetry={() => void pendingQuery.refetch()} />
      ) : (
        <ModerationTabs pendingVideos={pendingQuery.data} roadmapOptions={options} bansQuery={bansQuery} />
      )}
    </>
  )
}

type ModerationTabsProps = {
  pendingVideos: Video[]
  roadmapOptions: RoadmapOption[]
  bansQuery: UseQueryResult<VideoBannedUser[]>
}

function ModerationTabs({ pendingVideos, roadmapOptions, bansQuery }: ModerationTabsProps) {
  const bannedIds = new Set(bansQuery.data?.map((bannedUser) => bannedUser.id))
  return (
    <Tabs
      label={labels.tabsLabel}
      items={[
        {
          value: 'pending',
          label: labels.pendingTab,
          count: pendingVideos.length,
          content: <PendingVideos videos={pendingVideos} roadmapOptions={roadmapOptions} bannedIds={bannedIds} />,
        },
        {
          value: 'users',
          label: labels.usersTab,
          count: bansQuery.data?.length,
          content: <BannedUploaders bansQuery={bansQuery} />,
        },
      ]}
    />
  )
}

type PendingVideosProps = { videos: Video[]; roadmapOptions: RoadmapOption[]; bannedIds: Set<number> }

function PendingVideos({ videos, roadmapOptions, bannedIds }: PendingVideosProps) {
  if (videos.length === 0) return <PageState variant="empty" title={labels.empty.title} text={labels.empty.text} />
  return (
    <ul className="ec-stack" style={{ ...gap(16), listStyle: 'none', padding: 0 }}>
      {videos.map((video) => (
        <PendingVideoCard
          key={video.id}
          video={video}
          roadmapOptions={roadmapOptions}
          isAuthorBanned={video.authorId !== null && bannedIds.has(video.authorId)}
        />
      ))}
    </ul>
  )
}

function suggestedRoadmapLabel(video: Video, roadmapOptions: RoadmapOption[]): string | null {
  if (video.roadmapId === null) return labels.noSuggestedRoadmap
  return roadmapOptions.find((option) => option.id === video.roadmapId)?.label ?? null
}

function usePendingVideoCache(video: Video) {
  const queryClient = useQueryClient()
  const { refetchList, refetchRoadmap } = useRoadmapCache()
  function refreshAfterFailure(touchedRoadmapIds: (number | null)[]) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.pendingVideos, exact: true })
    void queryClient.invalidateQueries({ queryKey: queryKeys.video(video.id), exact: true })
    void refetchList()
    for (const roadmapId of new Set(touchedRoadmapIds)) if (roadmapId !== null) void refetchRoadmap(roadmapId)
  }
  function leaveQueue(touchedRoadmapIds: (number | null)[]) {
    queryClient.setQueryData<Video[]>(queryKeys.pendingVideos, (pending) =>
      pending?.filter((other) => other.id !== video.id),
    )
    refreshAfterFailure(touchedRoadmapIds)
  }
  return { leaveQueue, refreshAfterFailure }
}

type PendingVideoCardProps = { video: Video; roadmapOptions: RoadmapOption[]; isAuthorBanned: boolean }

function PendingVideoCard({ video, roadmapOptions, isAuthorBanned }: PendingVideoCardProps) {
  const fieldId = useId()
  const placementLabelId = `${fieldId}-placement`
  const [roadmapValue, setRoadmapValue] = useState(video.roadmapId === null ? '' : String(video.roadmapId))
  const [slotValue, setSlotValue] = useState(atEndValue)
  const [rejecting, setRejecting] = useState(false)
  const toast = useToast()
  const { leaveQueue, refreshAfterFailure } = usePendingVideoCache(video)

  const targetRoadmapId = roadmapValue === '' ? null : Number(roadmapValue)
  const targetQuery = useQuery({ ...roadmapQuery(targetRoadmapId ?? 0), enabled: targetRoadmapId !== null })
  const siblings = targetQuery.data ? siblingVideos(video.id, targetQuery.data.videos) : []
  const slot: PlacementSlot = slotValue === atEndValue ? 'end' : Number(slotValue)
  const isPlacementLoading = targetRoadmapId !== null && !targetQuery.data
  const placementError = targetRoadmapId !== null && targetQuery.isError ? targetQuery.error : null

  const approveMutation = useMutation({
    mutationFn: async () => {
      if (targetRoadmapId !== null && targetQuery.data) {
        const placements = placementsFor(video, targetRoadmapId, targetQuery.data.videos, slot)
        await settleAll(placements.map(({ videoId, position }) => placeVideo(videoId, targetRoadmapId, position)))
      }
      return approveVideo(video.id)
    },
    onSuccess: () => {
      toast.success(ptBR.toasts.videoApproved, video.title)
      leaveQueue([video.roadmapId, targetRoadmapId])
    },
    onError: (error) => {
      toast.error(ptBR.toasts.approveFailed, error)
      refreshAfterFailure([video.roadmapId, targetRoadmapId])
    },
  })

  const rejectMutation = useMutation({
    mutationFn: (reason: string) => rejectVideo(video.id, reason),
    onSuccess: () => {
      setRejecting(false)
      toast.success(ptBR.toasts.videoRejected, video.title)
      leaveQueue([video.roadmapId])
    },
  })

  function changeRoadmap(value: string) {
    setRoadmapValue(value)
    setSlotValue(atEndValue)
  }

  function closeRejectDialog(open: boolean) {
    if (open) return
    setRejecting(false)
    rejectMutation.reset()
  }

  const suggestedLabel = suggestedRoadmapLabel(video, roadmapOptions)
  const youTubeUrl = httpUrl(video.url)
  const isBusy = approveMutation.isPending || rejectMutation.isPending

  return (
    <li className="ec-card ec-stack" style={gap(14)}>
      <div className="ec-row ec-start" style={gap(14)}>
        <span className="ec-thumb ec-hide-m">
          <Icon name="play" />
        </span>
        <div className="ec-grow ec-stack" style={gap(4)}>
          <div className="ec-row ec-wrap ec-between" style={gap(8)}>
            <h2 className="ec-h3">{video.title}</h2>
            <VideoStatusBadge status={video.status} />
          </div>
          <div className="ec-li__meta">
            <span>
              <Icon name="clock" size="sm" /> {formatDuration(video.durationSeconds)}
            </span>
            {video.authorUsername !== null && <span>@{video.authorUsername}</span>}
          </div>
          {suggestedLabel !== null && <div className="ec-sm ec-muted">{labels.suggestedRoadmap(suggestedLabel)}</div>}
          {youTubeUrl !== null && (
            <a className="ec-row ec-sm" style={gap(6)} href={youTubeUrl} target="_blank" rel="noopener noreferrer">
              <Icon name="external" size="sm" />
              {labels.openYouTube} <span className="ec-sr">{labels.newTab}</span>
            </a>
          )}
        </div>
      </div>
      <div className="ec-field" role="group" aria-labelledby={placementLabelId}>
        <span className="ec-label" id={placementLabelId}>
          {labels.placementLabel}
        </span>
        <div className="ec-row" style={gap(8)}>
          <div className="ec-select-wrap ec-grow">
            <select
              className="ec-select"
              aria-label={labels.roadmapSelectLabel}
              value={roadmapValue}
              onChange={(event) => changeRoadmap(event.target.value)}
            >
              {roadmapValue === '' && <option value="">{labels.roadmapPlaceholder}</option>}
              {roadmapOptions.map((option) => (
                <option key={option.id} value={String(option.id)}>
                  {option.label}
                </option>
              ))}
            </select>
            <Icon name="chevronDown" size="sm" />
          </div>
          <div style={{ width: 96, flex: 'none' }}>
            <div className="ec-select-wrap">
              <select
                className="ec-select"
                aria-label={labels.positionSelectLabel}
                value={slotValue}
                disabled={targetRoadmapId === null}
                onChange={(event) => setSlotValue(event.target.value)}
              >
                {siblings.map((sibling, index) => (
                  <option key={sibling.id} value={String(index)}>
                    {labels.position(formatPosition(index))}
                  </option>
                ))}
                <option value={atEndValue}>{labels.atEnd}</option>
              </select>
              <Icon name="chevronDown" size="sm" />
            </div>
          </div>
        </div>
        {placementError !== null && (
          <div className="ec-alert ec-b-danger" role="alert">
            <Icon name="alertCircle" />
            <div className="ec-alert__msg">
              {labels.placementFailed}
              {placementError instanceof ApiError && placementError.detail !== null && ` ${placementError.detail}`}
            </div>
            <button className="ec-btn ec-btn--secondary ec-btn--sm" type="button" onClick={() => void targetQuery.refetch()}>
              <span>{ptBR.states.error.retry}</span>
            </button>
          </div>
        )}
      </div>
      <div className="ec-row ec-wrap ec-end" style={gap(8)}>
        {video.authorId !== null && video.authorUsername !== null && !isAuthorBanned && (
          <BanUploaderButton userId={video.authorId} username={video.authorUsername} disabled={isBusy} />
        )}
        <span className="ec-grow" />
        <button
          className="ec-btn ec-btn--danger-quiet ec-btn--sm"
          type="button"
          disabled={isBusy}
          onClick={() => setRejecting(true)}
        >
          <Icon name="close" />
          <span>{labels.reject}</span>
        </button>
        <button
          className="ec-btn ec-btn--primary ec-btn--sm"
          type="button"
          disabled={isBusy || isPlacementLoading}
          aria-busy={approveMutation.isPending || undefined}
          onClick={() => approveMutation.mutate()}
        >
          <Icon name={approveMutation.isPending ? 'loader' : 'check'} spin={approveMutation.isPending} />
          <span>{labels.approve}</span>
        </button>
      </div>
      <RejectVideoDialog
        open={rejecting}
        onOpenChange={closeRejectDialog}
        videoTitle={video.title}
        onReject={(reason) => rejectMutation.mutate(reason)}
        pending={rejectMutation.isPending}
        error={rejectMutation.error}
      />
    </li>
  )
}
