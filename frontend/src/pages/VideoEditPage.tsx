import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router'
import { queryKeys } from '@/api/queryKeys'
import type { Me, Video, VideoInput } from '@/api/types'
import { updateVideo } from '@/api/videos'
import { useSession } from '@/auth/session'
import { useTopbar } from '@/components/AppFrame'
import { ApiErrorState } from '@/components/ApiErrorState'
import { Icon } from '@/components/Icon'
import { LoadingList } from '@/components/LoadingList'
import { PageState } from '@/components/PageState'
import { roadmapsPath, videoPath } from '@/components/paths'
import { RoadmapCrumbs } from '@/components/RoadmapCrumbs'
import { useRoadmapTrail } from '@/components/roadmapTree'
import { useToast } from '@/components/useToast'
import { canModifyAuthored, parseRouteId } from '@/components/authorship'
import { videoQuery, type VideoWithReaction } from '@/components/videoAccess'
import { VideoForm, type VideoFormValues } from '@/components/VideoForm'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.videoEdit

export function VideoEditPage() {
  const videoId = parseRouteId(useParams().id)
  const sessionQuery = useSession()
  const detailQuery = useQuery({ ...videoQuery(videoId ?? 0), enabled: videoId !== null })
  useTopbar({ title: labels.title, backTo: videoId === null ? roadmapsPath : videoPath(videoId) })

  if (videoId === null) return <PageState headingLevel={1} variant="notFound" />
  if (sessionQuery.isPending || detailQuery.isPending) return <LoadingList />
  if (detailQuery.isError) {
    return <ApiErrorState headingLevel={1} error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />
  }
  if (!sessionQuery.data) return <PageState headingLevel={1} variant="sessionExpired" />
  if (!canModifyAuthored(sessionQuery.data, detailQuery.data)) {
    return <PageState headingLevel={1} variant="forbidden" text={labels.forbiddenText} />
  }
  return <VideoEdit video={detailQuery.data} session={sessionQuery.data} />
}

type VideoEditProps = { video: VideoWithReaction; session: Me }

function VideoEdit({ video, session }: VideoEditProps) {
  const { trail } = useRoadmapTrail(video.roadmapId)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()
  const returnsToApproval = session.role === 'user' && video.status !== 'Pending'

  const updateMutation = useMutation({
    mutationFn: (input: VideoInput) => updateVideo(video.id, input),
    onSuccess: (updated: Video) => {
      queryClient.setQueryData<VideoWithReaction>(queryKeys.video(video.id), (cached) => ({ ...cached, ...updated }))
      if (updated.roadmapId !== null) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.roadmap(updated.roadmapId), exact: true })
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.roadmaps, exact: true })
      toast.success(ptBR.toasts.videoUpdated, updated.title)
      void navigate(videoPath(video.id))
    },
  })

  function submit({ url, title, durationSeconds }: VideoFormValues) {
    updateMutation.mutate({ url, title, durationSeconds })
  }

  return (
    <>
      <div className="ec-page-head">
        <div className="ec-grow">
          <RoadmapCrumbs
            ancestors={trail}
            trailing={[{ to: videoPath(video.id), title: video.title }]}
            current={labels.crumb}
          />
          <h1 className="ec-h1">{labels.title}</h1>
        </div>
      </div>
      <div className="app-form-column">
        <VideoForm
          initialValues={video}
          notice={returnsToApproval && <ReapprovalNotice />}
          submitLabel={labels.save}
          submitIcon="check"
          pending={updateMutation.isPending}
          error={updateMutation.error}
          onSubmit={submit}
          onCancel={() => void navigate(videoPath(video.id))}
        />
      </div>
    </>
  )
}

function ReapprovalNotice() {
  return (
    <div className="ec-alert ec-b-warning" role="note">
      <Icon name="clock" />
      <div className="ec-alert__msg">
        <strong>{labels.reapprovalStrong}</strong>
        {labels.reapprovalText}
      </div>
    </div>
  )
}
