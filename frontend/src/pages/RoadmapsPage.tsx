import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { loginUrl } from '@/api/auth'
import { queryKeys } from '@/api/queryKeys'
import { listRoadmaps, updateRoadmap } from '@/api/roadmaps'
import type { Me, Roadmap } from '@/api/types'
import { useSession } from '@/auth/session'
import { ApiErrorState } from '@/components/ApiErrorState'
import { AccessBadge } from '@/components/Badges'
import { formatPosition, formatTotalDuration } from '@/components/format'
import { gap } from '@/components/gap'
import { Icon } from '@/components/Icon'
import { LoadingList } from '@/components/LoadingList'
import { PageState } from '@/components/PageState'
import { roadmapPath, roadmapsPath, videoUploadPath } from '@/components/paths'
import { RoadmapDialog } from '@/components/RoadmapDialog'
import { SaveOrderButton } from '@/components/SaveOrderButton'
import { newRoadmapInput, nextPosition, roadmapInputOf } from '@/components/roadmapInput'
import { ReorderAnnouncer, ReorderControls, ReorderHandle } from '@/components/ReorderControls'
import { useDragRows, type DragRowProps } from '@/components/useDragRows'
import { useReorder, type ReorderChange } from '@/components/useReorder'
import { useRoadmapCache, useRoadmapWrites } from '@/components/useRoadmapWrites'
import { useSaveOrder } from '@/components/useSaveOrder'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.roadmaps

const noRoadmaps: Roadmap[] = []

type RoadmapsQuery = UseQueryResult<Roadmap[]>

export function RoadmapsPage() {
  const sessionQuery = useSession()
  const roadmapsQuery = useQuery({ queryKey: queryKeys.roadmaps, queryFn: listRoadmaps })

  if (sessionQuery.isPending) return <LoadingList />
  const session = sessionQuery.data ?? null
  if (session?.role === 'admin') return <AdminRoadmaps roadmapsQuery={roadmapsQuery} />
  const isVisitor = session === null

  return (
    <>
      <RoadmapsHead actions={<LearnerActions session={session} />} />
      {isVisitor && (
        <div className="ec-alert ec-b-info" role="note">
          <Icon name="lock" />
          <div className="ec-alert__msg">
            {labels.visitorAlertBefore}
            <strong>{labels.visitorAlertStrong}</strong>
            {labels.visitorAlertAfter}
          </div>
        </div>
      )}
      <RoadmapGrid roadmapsQuery={roadmapsQuery} marginTop={isVisitor ? 16 : 0}>
        {(roadmaps) => roadmaps.map((roadmap, index) => <RoadmapCard key={roadmap.id} roadmap={roadmap} index={index} />)}
      </RoadmapGrid>
    </>
  )
}

function AdminRoadmaps({ roadmapsQuery }: { roadmapsQuery: RoadmapsQuery }) {
  const roadmaps = roadmapsQuery.data ?? noRoadmaps
  const reorder = useReorder(roadmaps)
  const dragRow = useDragRows(reorder)
  const [createOpen, setCreateOpen] = useState(false)
  const [editing, setEditing] = useState<Roadmap | null>(null)
  const { createMutation, editMutation } = useRoadmapWrites()
  const { cacheRoadmap, refetchList } = useRoadmapCache()

  const saveOrderMutation = useSaveOrder(async ({ item, position }: ReorderChange<Roadmap>) => {
    cacheRoadmap(await updateRoadmap(item.id, { ...roadmapInputOf(item), position }))
  }, refetchList)

  function changeCreateOpen(open: boolean) {
    setCreateOpen(open)
    if (!open) createMutation.reset()
  }

  function changeEditOpen(open: boolean) {
    if (open) return
    setEditing(null)
    editMutation.reset()
  }

  const actions = (
    <div className="ec-row ec-wrap ec-actions" style={gap(8)}>
      <button
        className="ec-btn ec-btn--primary"
        type="button"
        disabled={!roadmapsQuery.isSuccess}
        onClick={() => setCreateOpen(true)}
      >
        <Icon name="plus" />
        <span>{labels.newRoadmap}</span>
      </button>
      <SaveOrderButton
        variant="secondary"
        isDirty={reorder.isDirty}
        pending={saveOrderMutation.isPending}
        onSave={() => saveOrderMutation.mutate(reorder.changed())}
      />
    </div>
  )

  return (
    <>
      <RoadmapsHead actions={actions} />
      <RoadmapGrid roadmapsQuery={roadmapsQuery} marginTop={0}>
        {() =>
          reorder.items.map((roadmap, index) => (
            <RoadmapCard
              key={roadmap.id}
              roadmap={roadmap}
              index={index}
              dragProps={dragRow(index)}
              controls={
                <ReorderControls reorder={reorder} id={roadmap.id}>
                  <button
                    className="ec-btn ec-btn--ghost ec-btn--sm ec-btn--icon"
                    type="button"
                    aria-label={labels.editRoadmap}
                    onClick={() => setEditing(roadmap)}
                  >
                    <Icon name="rename" />
                  </button>
                </ReorderControls>
              }
            />
          ))
        }
      </RoadmapGrid>
      <ReorderAnnouncer reorder={reorder} describe={ptBR.reorder.movedRoadmap} />
      <RoadmapDialog
        open={createOpen}
        onOpenChange={changeCreateOpen}
        roadmap={newRoadmapInput(null, nextPosition(roadmaps))}
        onSubmit={(input) => createMutation.mutate(input)}
        pending={createMutation.isPending}
        error={createMutation.error}
      />
      <RoadmapDialog
        open={editing !== null}
        onOpenChange={changeEditOpen}
        roadmap={editing ? roadmapInputOf(editing) : newRoadmapInput(null, 0)}
        editing
        onSubmit={(input) => editing && editMutation.mutate({ id: editing.id, input }, { onSuccess: () => setEditing(null) })}
        pending={editMutation.isPending}
        error={editMutation.error}
      />
    </>
  )
}

function RoadmapsHead({ actions }: { actions: ReactNode }) {
  return (
    <div className="ec-page-head">
      <div className="ec-grow">
        <h1 className="ec-h1">{labels.title}</h1>
        <p className="ec-lead">{labels.lead}</p>
      </div>
      {actions}
    </div>
  )
}

function LearnerActions({ session }: { session: Me | null }) {
  if (session === null) {
    return (
      <div className="ec-row ec-wrap ec-actions" style={gap(8)}>
        <a className="ec-btn ec-btn--primary" href={loginUrl(roadmapsPath)}>
          <Icon name="github" />
          <span>{ptBR.login.signIn}</span>
        </a>
      </div>
    )
  }
  return (
    <div className="ec-row ec-wrap ec-actions" style={gap(8)}>
      <Link className="ec-btn ec-btn--secondary" to={videoUploadPath(null)}>
        <Icon name="upload" />
        <span>{labels.uploadVideo}</span>
      </Link>
    </div>
  )
}

type RoadmapGridProps = {
  roadmapsQuery: RoadmapsQuery
  marginTop: number
  children: (roadmaps: Roadmap[]) => ReactNode
}

function RoadmapGrid({ roadmapsQuery, marginTop, children }: RoadmapGridProps) {
  if (roadmapsQuery.isPending) return <LoadingList />
  if (roadmapsQuery.isError) {
    return <ApiErrorState error={roadmapsQuery.error} onRetry={() => void roadmapsQuery.refetch()} />
  }
  if (roadmapsQuery.data.length === 0) {
    return <PageState variant="empty" title={labels.empty.title} text={labels.empty.text} />
  }
  return (
    <ol className="ec-grid" style={{ listStyle: 'none', padding: 0, marginTop }}>
      {children(roadmapsQuery.data)}
    </ol>
  )
}

type RoadmapCardProps = {
  roadmap: Roadmap
  index: number
  dragProps?: DragRowProps
  controls?: ReactNode
}

function RoadmapCard({ roadmap, index, dragProps, controls }: RoadmapCardProps) {
  const totalSeconds = roadmap.videos.reduce((total, video) => total + video.durationSeconds, 0)
  return (
    <li className="ec-card ec-stack" style={gap(8)} {...dragProps}>
      <div className="ec-row ec-between">
        {controls && <ReorderHandle />}
        <span className="ec-num">{formatPosition(index)}</span>
        <span className="ec-grow" />
        <AccessBadge isOpenAccess={roadmap.isOpenAccess} />
        {controls}
      </div>
      <h2 className="ec-h3">
        <Link className="app-card-link" to={roadmapPath(roadmap.id)}>
          {roadmap.title}
        </Link>
      </h2>
      <div className="ec-li__meta">
        <Icon name="video" size="sm" />
        <span>{labels.videoCount(roadmap.videos.length)}</span>
        <span>{formatTotalDuration(totalSeconds)}</span>
        {roadmap.children.length > 0 && <span>{labels.childCount(roadmap.children.length)}</span>}
      </div>
      {roadmap.children.length > 0 && (
        <ul className="ec-sub ec-stack" style={{ ...gap(6), marginTop: 12 }}>
          {roadmap.children.map((child) => (
            <li key={child.id} className="ec-row ec-sm" style={gap(8)}>
              <Icon name="folder" size="sm" />
              <Link to={roadmapPath(child.id)}>{child.title}</Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}
