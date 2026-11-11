import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router'
import { ApiError } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'
import type { Video, VideoCreateInput } from '@/api/types'
import { getMyProfile } from '@/api/users'
import { createVideo } from '@/api/videos'
import { useSession } from '@/auth/session'
import { useTopbar } from '@/components/AppFrame'
import { Icon } from '@/components/Icon'
import { LoadingList } from '@/components/LoadingList'
import { PageState } from '@/components/PageState'
import { roadmapPath, roadmapsPath, videoPath } from '@/components/paths'
import { RoadmapCrumbs } from '@/components/RoadmapCrumbs'
import { useRoadmapOptions } from '@/components/roadmapTree'
import { useToast } from '@/components/useToast'
import { VideoForm, type VideoFormValues } from '@/components/VideoForm'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.videoUpload

const roadmapQueryParam = 'trilha'

function parsePositiveId(raw: string | null): number | null {
  if (raw === null || !/^\d+$/.test(raw)) return null
  const id = Number(raw)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

const isForbidden = (error: unknown) => error instanceof ApiError && error.status === 403

export function VideoUploadPage() {
  const session = useSession().data ?? null
  const isUser = session?.role === 'user'
  const requestedRoadmapId = parsePositiveId(useSearchParams()[0].get(roadmapQueryParam))
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()
  useTopbar({ title: labels.title, backTo: roadmapsPath })

  const profileQuery = useQuery({ queryKey: queryKeys.myProfile, queryFn: getMyProfile, enabled: isUser })
  const { options, isPending: optionsPending } = useRoadmapOptions()

  const createMutation = useMutation({
    mutationFn: (input: VideoCreateInput) => createVideo(input),
    onSuccess: (video: Video) => {
      queryClient.setQueryData(queryKeys.video(video.id), video)
      if (video.roadmapId !== null) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.roadmap(video.roadmapId), exact: true })
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.roadmaps, exact: true })
      toast.success(isUser ? ptBR.toasts.videoSubmitted : ptBR.toasts.videoPublished)
      void navigate(videoPath(video.id))
    },
  })

  if (session === null) return <PageState headingLevel={1} variant="sessionExpired" />

  const isBanned = profileQuery.data?.isBannedFromVideos === true || isForbidden(createMutation.error)
  const isLoading = (isUser && profileQuery.isPending) || optionsPending
  const preselectedRoadmapId = options.some((option) => option.id === requestedRoadmapId) ? requestedRoadmapId : null
  const cancelPath = preselectedRoadmapId === null ? roadmapsPath : roadmapPath(preselectedRoadmapId)

  function submit({ roadmapId, ...video }: VideoFormValues) {
    if (roadmapId === null) return
    createMutation.mutate({ ...video, roadmapId })
  }

  return (
    <>
      <div className="ec-page-head">
        <div className="ec-grow">
          <RoadmapCrumbs ancestors={[]} current={labels.title} />
          <h1 className="ec-h1">{labels.title}</h1>
          {!isBanned && <p className="ec-lead">{labels.lead}</p>}
        </div>
      </div>
      {isBanned ? (
        <PageState variant="uploadBlocked" />
      ) : isLoading ? (
        <LoadingList />
      ) : (
        <div className="app-form-column">
          <VideoForm
            initialValues={{ roadmapId: preselectedRoadmapId }}
            roadmapOptions={options}
            notice={isUser && <ApprovalNotice />}
            submitLabel={isUser ? labels.submitForApproval : labels.publish}
            submitIcon="upload"
            pending={createMutation.isPending}
            error={createMutation.error}
            onSubmit={submit}
            onCancel={() => void navigate(cancelPath)}
          />
        </div>
      )}
    </>
  )
}

function ApprovalNotice() {
  return (
    <div className="ec-alert ec-b-warning" role="note">
      <Icon name="clock" />
      <div className="ec-alert__msg">
        <strong>{labels.approvalStrong}</strong>
        {labels.approvalText}
      </div>
    </div>
  )
}
