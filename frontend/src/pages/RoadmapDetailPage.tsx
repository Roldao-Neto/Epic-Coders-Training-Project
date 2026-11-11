import { useQueries, useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'
import { deleteRoadmap } from '@/api/roadmaps'
import type { Me, Roadmap, RoadmapSummary, RoadmapVideo } from '@/api/types'
import { placeVideo } from '@/api/videos'
import { useSession } from '@/auth/session'
import { useTopbar } from '@/components/AppFrame'
import { ApiErrorState } from '@/components/ApiErrorState'
import { parseRouteId } from '@/components/authorship'
import { AuthorActions } from '@/components/AuthorActions'
import { AccessBadge, VideoStatusBadge } from '@/components/Badges'
import { formatDuration, formatPosition, formatTotalDuration } from '@/components/format'
import { gap } from '@/components/gap'
import { Icon } from '@/components/Icon'
import { LoadingList } from '@/components/LoadingList'
import { loginRedirectPath } from '@/components/navigation'
import { PageState } from '@/components/PageState'
import { roadmapPath, roadmapsPath, videoPath, videoUploadPath } from '@/components/paths'
import { RoadmapCrumbs } from '@/components/RoadmapCrumbs'
import { RoadmapDialog } from '@/components/RoadmapDialog'
import { newRoadmapInput, nextPosition, roadmapInputOf } from '@/components/roadmapInput'
import { roadmapQuery, useRoadmapAncestors } from '@/components/roadmapTree'
import { ReorderAnnouncer, ReorderControls, ReorderHandle } from '@/components/ReorderControls'
import { SaveOrderButton } from '@/components/SaveOrderButton'
import { useDragRows } from '@/components/useDragRows'
import { useReorder, type ReorderChange } from '@/components/useReorder'
import { useRoadmapCache, useRoadmapWrites } from '@/components/useRoadmapWrites'
import { useSaveOrder } from '@/components/useSaveOrder'
import { useToast } from '@/components/useToast'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.roadmaps
const removeLabels = ptBR.dialogs.removeRoadmap

const totalDuration = (videos: RoadmapVideo[]) => videos.reduce((total, video) => total + video.durationSeconds, 0)

const visibleVideos = (videos: RoadmapVideo[], isAdmin: boolean) =>
  isAdmin ? videos.filter((video) => video.status === 'Approved') : videos

const videosSummary = (videos: RoadmapVideo[]) =>
  [labels.videoCount(videos.length), formatTotalDuration(totalDuration(videos))].join(labels.metaSeparator)

export function RoadmapDetailPage() {
  const roadmapId = parseRouteId(useParams().id)
  const sessionQuery = useSession()
  const detailQuery = useQuery({ ...roadmapQuery(roadmapId ?? 0), enabled: roadmapId !== null })
  const roadmap = detailQuery.data
  const parentId = roadmap?.parentId ?? null
  useTopbar({
    title: roadmap?.title ?? labels.title,
    backTo: parentId === null ? roadmapsPath : roadmapPath(parentId),
  })

  if (roadmapId === null) return <PageState headingLevel={1} variant="notFound" />
  if (sessionQuery.isPending || detailQuery.isPending) return <LoadingList />
  const session = sessionQuery.data ?? null
  if (detailQuery.isError) {
    const isNotFound = detailQuery.error instanceof ApiError && detailQuery.error.status === 404
    if (isNotFound && session === null) {
      return (
        <PageState
          headingLevel={1}
          variant="sessionExpired"
          code={labels.restricted.code}
          title={labels.restricted.title}
          text={labels.restricted.text}
        />
      )
    }
    return <ApiErrorState headingLevel={1} error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />
  }
  return <RoadmapDetail key={detailQuery.data.id} roadmap={detailQuery.data} session={session} />
}

type RoadmapDetailProps = { roadmap: Roadmap; session: Me | null }

function RoadmapDetail({ roadmap, session }: RoadmapDetailProps) {
  const isAdmin = session?.role === 'admin'
  const videos = useMemo(() => visibleVideos(roadmap.videos, isAdmin), [roadmap.videos, isAdmin])
  const { ancestors } = useRoadmapAncestors(roadmap)
  const parent = ancestors.at(-1)
  const parentTitle = parent !== undefined && parent.id === roadmap.parentId ? parent.title : null
  const meta = [videosSummary(videos), labels.order(formatPosition(roadmap.position))].join(labels.metaSeparator)

  return (
    <>
      <div className="ec-page-head">
        <div className="ec-grow">
          <RoadmapCrumbs ancestors={ancestors} current={roadmap.title} />
          <h1 className="ec-h1">{roadmap.title}</h1>
          {parentTitle !== null && <p className="ec-lead">{labels.childLead(parentTitle)}</p>}
        </div>
        {session !== null && (
          <div className="ec-row ec-wrap ec-actions" style={gap(8)}>
            {isAdmin && <AdminRoadmapActions roadmap={roadmap} />}
            <Link className="ec-btn ec-btn--secondary" to={videoUploadPath(roadmap.id)}>
              <Icon name="upload" />
              <span>{labels.uploadVideo}</span>
            </Link>
          </div>
        )}
      </div>
      <div className="ec-row ec-wrap" style={{ ...gap(8), margin: '-8px 0 24px' }}>
        <AccessBadge isOpenAccess={roadmap.isOpenAccess} />
        <span className="ec-mono ec-subtle">{meta}</span>
      </div>
      {roadmap.children.length > 0 && <ChildRoadmaps roadmaps={roadmap.children} isAdmin={isAdmin} />}
      <section className={roadmap.children.length > 0 ? 'ec-section' : undefined}>
        <div className="ec-row ec-between">
          <h2 className="ec-h2">{labels.videosTitle}</h2>
          <span className="ec-mono ec-subtle">{labels.videosInOrder}</span>
        </div>
        {videos.length === 0 ? (
          <p className="ec-subtle">{labels.noVideos}</p>
        ) : isAdmin ? (
          <ReorderableVideos roadmapId={roadmap.id} videos={videos} />
        ) : (
          <ol className="ec-list">
            {videos.map((video, index) => (
              <VideoRow key={video.id} video={video} index={index} isVisitor={session === null} />
            ))}
          </ol>
        )}
      </section>
    </>
  )
}

function AdminRoadmapActions({ roadmap }: { roadmap: Roadmap }) {
  const [dialog, setDialog] = useState<'edit' | 'createChild' | null>(null)
  const { createMutation, editMutation } = useRoadmapWrites()
  const { refetchList, refetchRoadmap } = useRoadmapCache()
  const navigate = useNavigate()
  const toast = useToast()

  function closeDialog(open: boolean) {
    if (open) return
    setDialog(null)
    createMutation.reset()
    editMutation.reset()
  }

  function onRemoved() {
    toast.success(ptBR.toasts.roadmapRemoved, roadmap.title)
    void refetchList()
    if (roadmap.parentId !== null) void refetchRoadmap(roadmap.parentId)
    void navigate(roadmap.parentId === null ? roadmapsPath : roadmapPath(roadmap.parentId))
  }

  return (
    <>
      <AuthorActions
        onEdit={() => setDialog('edit')}
        confirmation={{
          title: removeLabels.title(roadmap.title),
          consequence: removeLabels.text,
          confirmLabel: removeLabels.confirm,
        }}
        remove={() => deleteRoadmap(roadmap.id)}
        onRemoved={onRemoved}
        removedQueryKey={queryKeys.roadmap(roadmap.id)}
      />
      <button className="ec-btn ec-btn--primary" type="button" onClick={() => setDialog('createChild')}>
        <Icon name="plus" />
        <span>{labels.newChildRoadmap}</span>
      </button>
      <RoadmapDialog
        open={dialog === 'edit'}
        onOpenChange={closeDialog}
        roadmap={roadmapInputOf(roadmap)}
        editing
        onSubmit={(input) => editMutation.mutate({ id: roadmap.id, input }, { onSuccess: () => setDialog(null) })}
        pending={editMutation.isPending}
        error={editMutation.error}
      />
      <RoadmapDialog
        open={dialog === 'createChild'}
        onOpenChange={closeDialog}
        roadmap={newRoadmapInput(roadmap.id, nextPosition(roadmap.children))}
        onSubmit={(input) => createMutation.mutate(input)}
        pending={createMutation.isPending}
        error={createMutation.error}
      />
    </>
  )
}

type ReorderableVideosProps = { roadmapId: number; videos: RoadmapVideo[] }

function ReorderableVideos({ roadmapId, videos }: ReorderableVideosProps) {
  const reorder = useReorder(videos)
  const dragRow = useDragRows(reorder)
  const { refetchRoadmap } = useRoadmapCache()
  const saveOrderMutation = useSaveOrder(
    ({ item, position }: ReorderChange<RoadmapVideo>) => placeVideo(item.id, roadmapId, position),
    () => refetchRoadmap(roadmapId),
  )

  return (
    <>
      <div className="ec-alert ec-b-info" role="note">
        <Icon name="info" />
        <div className="ec-alert__msg">
          {labels.reorderHintBefore}
          <strong>{labels.reorderHintStrong}</strong>
          {labels.reorderHintAfter}
        </div>
      </div>
      <ol className="ec-list" style={{ marginTop: 12 }}>
        {reorder.items.map((video, index) => (
          <li key={video.id} {...dragRow(index)}>
            <div className="ec-li">
              <ReorderHandle />
              <span className="ec-num">{formatPosition(index)}</span>
              <span className="ec-thumb ec-hide-m">
                <Icon name="play" />
              </span>
              <span className="ec-li__body">
                <Link className="ec-li__title app-card-link" to={videoPath(video.id)}>
                  {video.title}
                </Link>
                <span className="ec-li__meta">
                  <span>
                    <Icon name="clock" size="sm" /> {formatDuration(video.durationSeconds)}
                  </span>
                </span>
              </span>
              <ReorderControls reorder={reorder} id={video.id} />
            </div>
          </li>
        ))}
      </ol>
      <ReorderAnnouncer reorder={reorder} describe={ptBR.reorder.movedVideo} />
      <div className="ec-row ec-end" style={{ ...gap(8), marginTop: 12 }}>
        <button className="ec-btn ec-btn--ghost" type="button" disabled={!reorder.isDirty} onClick={reorder.reset}>
          <span>{labels.discardOrder}</span>
        </button>
        <SaveOrderButton
          variant="primary"
          isDirty={reorder.isDirty}
          pending={saveOrderMutation.isPending}
          onSave={() => saveOrderMutation.mutate(reorder.changed())}
        />
      </div>
    </>
  )
}

function ChildRoadmaps({ roadmaps, isAdmin }: { roadmaps: RoadmapSummary[]; isAdmin: boolean }) {
  const childQueries = useQueries({ queries: roadmaps.map((child) => roadmapQuery(child.id)) })
  return (
    <section>
      <div className="ec-row ec-between" style={{ marginBottom: 12 }}>
        <h2 className="ec-h2">{labels.childrenTitle}</h2>
      </div>
      <div className="ec-grid-2">
        {roadmaps.map((child, index) => {
          const loaded = childQueries[index]?.data
          return (
            <Link key={child.id} className="ec-card ec-card--link ec-row" style={gap(12)} to={roadmapPath(child.id)}>
              <span className="ec-state__icon ec-b-brand" style={{ width: 40, height: 40 }}>
                <Icon name="folder" size="sm" />
              </span>
              <span className="ec-grow">
                <span className="ec-h3" style={{ display: 'block' }}>
                  {child.title}
                </span>
                {loaded && (
                  <span className="ec-mono ec-subtle">{videosSummary(visibleVideos(loaded.videos, isAdmin))}</span>
                )}
              </span>
              <Icon name="chevronRight" />
            </Link>
          )
        })}
      </div>
    </section>
  )
}

type VideoRowProps = { video: RoadmapVideo; index: number; isVisitor: boolean }

function VideoRow({ video, index, isVisitor }: VideoRowProps) {
  const target = isVisitor ? loginRedirectPath(videoPath(video.id)) : videoPath(video.id)
  return (
    <li>
      <Link className="ec-li" to={target}>
        <span className="ec-num">{formatPosition(index)}</span>
        <span className="ec-thumb">
          <Icon name="play" />
        </span>
        <span className="ec-li__body">
          <span className="ec-li__title">{video.title}</span>
          <span className="ec-li__meta">
            <span>
              <Icon name="clock" size="sm" /> {formatDuration(video.durationSeconds)}
            </span>
            <VideoStatusBadge status={video.status} />
            {video.status === 'Pending' && <span className="ec-cap ec-subtle">{labels.pendingCaption}</span>}
            {video.status === 'Rejected' && video.rejectionReason && (
              <span className="ec-cap ec-subtle">{labels.rejectionCaption(video.rejectionReason)}</span>
            )}
          </span>
        </span>
        <Icon name="chevronRight" />
      </Link>
    </li>
  )
}
