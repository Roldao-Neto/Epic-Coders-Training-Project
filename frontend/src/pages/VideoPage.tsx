import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router'
import { queryKeys } from '@/api/queryKeys'
import type { Me, Question, Roadmap } from '@/api/types'
import { getMyProfile } from '@/api/users'
import { deleteVideo, dislikeVideo, likeVideo, listVideoQuestions } from '@/api/videos'
import { useSession } from '@/auth/session'
import { useTopbar } from '@/components/AppFrame'
import { ApiErrorState } from '@/components/ApiErrorState'
import { AuthorActions } from '@/components/AuthorActions'
import { CommentThread } from '@/components/CommentThread'
import { VideoStatusBadge } from '@/components/Badges'
import { formatDuration, formatPosition } from '@/components/format'
import { gap } from '@/components/gap'
import { Icon } from '@/components/Icon'
import { PageState } from '@/components/PageState'
import { questionPath, roadmapPath, roadmapsPath, videoEditPath, videoPath, videoUploadPath } from '@/components/paths'
import { questionOrigin, questionStatusOf, type QuestionStatus } from '@/components/questionStatus'
import { ReactionControl } from '@/components/ReactionControl'
import { RoadmapCrumbs } from '@/components/RoadmapCrumbs'
import { useRoadmapTrail } from '@/components/roadmapTree'
import { useToast } from '@/components/useToast'
import { canModifyAuthored, parseRouteId } from '@/components/authorship'
import { videoQuery, type VideoWithReaction } from '@/components/videoAccess'
import { Verdict } from '@/components/Verdict'
import { VideoPlayer } from '@/components/VideoPlayer'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.video

export function VideoPage() {
  const videoId = parseRouteId(useParams().id)
  const sessionQuery = useSession()
  const detailQuery = useQuery({ ...videoQuery(videoId ?? 0), enabled: videoId !== null })
  const video = detailQuery.data
  const roadmapId = video?.roadmapId ?? null
  useTopbar({
    title: video?.title ?? labels.title,
    backTo: roadmapId === null ? roadmapsPath : roadmapPath(roadmapId),
  })

  if (videoId === null) return <PageState headingLevel={1} variant="notFound" />
  if (sessionQuery.isPending || detailQuery.isPending) return <VideoSkeleton />
  if (detailQuery.isError) {
    return <ApiErrorState headingLevel={1} error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />
  }
  if (!sessionQuery.data) return <PageState headingLevel={1} variant="sessionExpired" />
  return <VideoDetail video={detailQuery.data} session={sessionQuery.data} />
}

function VideoSkeleton() {
  return (
    <div className="ec-grid-main" aria-busy="true" aria-label={labels.loading}>
      <div className="ec-stack" style={gap(12)}>
        <span className="ec-skel ec-skel--block" />
        <span className="ec-skel ec-skel--lg" style={{ width: '60%' }} />
        <span className="ec-skel" style={{ width: '40%' }} />
      </div>
      <div className="ec-stack" style={gap(12)}>
        <span className="ec-skel ec-skel--lg" style={{ width: '50%' }} />
        <span className="ec-skel ec-skel--block" />
      </div>
      <span className="ec-sr" role="status">
        {labels.loading}
      </span>
    </div>
  )
}

type VideoDetailProps = { video: VideoWithReaction; session: Me }

function VideoDetail({ video, session }: VideoDetailProps) {
  const { roadmap, trail } = useRoadmapTrail(video.roadmapId)
  const isAdmin = session.role === 'admin'

  return (
    <>
      <div className="ec-page-head">
        <div className="ec-grow">
          <RoadmapCrumbs ancestors={trail} current={video.title} />
        </div>
      </div>
      <div className="ec-grid-main">
        <div>
          <VideoPlayer url={video.url} title={video.title} />
          <div className="ec-stack" style={{ ...gap(12), marginTop: 16 }}>
            <h1 className="ec-h1 app-video-title">{video.title}</h1>
            <div className="ec-row ec-wrap ec-between" style={gap(12)}>
              <div className="ec-row ec-wrap" style={gap(12)}>
                <span className="ec-mono ec-subtle">
                  <Icon name="clock" size="sm" /> {formatDuration(video.durationSeconds)}
                </span>
                <span className="ec-mono ec-subtle">
                  {video.authorUsername === null ? labels.unknownAuthor : labels.author(video.authorUsername)}
                </span>
                {roadmap && <RoadmapPosition roadmap={roadmap} videoId={video.id} />}
              </div>
              <VideoReactions video={video} readOnly={isAdmin} />
            </div>
            {video.status !== 'Approved' && (
              <div className="ec-row ec-wrap" style={gap(8)}>
                <VideoStatusBadge status={video.status} />
                {video.status === 'Pending' && <span className="ec-cap ec-subtle">{ptBR.roadmaps.pendingCaption}</span>}
                {video.status === 'Rejected' && video.rejectionReason && (
                  <span className="ec-cap ec-subtle">{ptBR.roadmaps.rejectionCaption(video.rejectionReason)}</span>
                )}
              </div>
            )}
            <div className="ec-row ec-wrap" style={gap(8)}>
              {roadmap && <RoadmapNavigation roadmap={roadmap} videoId={video.id} />}
              <span className="ec-grow" />
              {canModifyAuthored(session, video) && <VideoOwnerActions video={video} />}
              <Link className="ec-btn ec-btn--ghost ec-btn--sm" to={videoUploadPath(video.roadmapId)}>
                <Icon name="upload" />
                <span>{labels.uploadVideo}</span>
              </Link>
            </div>
          </div>
          <CommentThread videoId={video.id} viewer={session} />
        </div>
        <aside className="ec-stack" style={gap(24)}>
          <LinkedQuestions videoId={video.id} isAdmin={isAdmin} />
        </aside>
      </div>
    </>
  )
}

function VideoOwnerActions({ video }: { video: VideoWithReaction }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  return (
    <AuthorActions
      small
      editTo={videoEditPath(video.id)}
      confirmation={{
        title: ptBR.dialogs.removeVideo.title(video.title),
        consequence: ptBR.dialogs.removeVideo.text,
        confirmLabel: ptBR.dialogs.removeVideo.confirm,
      }}
      remove={() => deleteVideo(video.id)}
      removedQueryKey={queryKeys.video(video.id)}
      onRemoved={() => {
        if (video.roadmapId !== null) {
          void queryClient.invalidateQueries({ queryKey: queryKeys.roadmap(video.roadmapId), exact: true })
        }
        void queryClient.invalidateQueries({ queryKey: queryKeys.roadmaps, exact: true })
        toast.success(ptBR.toasts.videoRemoved, video.title)
        void navigate(video.roadmapId === null ? roadmapsPath : roadmapPath(video.roadmapId))
      }}
    />
  )
}

type RoadmapPlacementProps = { roadmap: Roadmap; videoId: number }

const twoDigitCount = (count: number) => formatPosition(count - 1)

function RoadmapPosition({ roadmap, videoId }: RoadmapPlacementProps) {
  const index = roadmap.videos.findIndex((candidate) => candidate.id === videoId)
  if (index < 0) return null
  return (
    <span className="ec-mono ec-subtle">
      {labels.position(formatPosition(index), twoDigitCount(roadmap.videos.length))}
    </span>
  )
}

function RoadmapNavigation({ roadmap, videoId }: RoadmapPlacementProps) {
  const index = roadmap.videos.findIndex((candidate) => candidate.id === videoId)
  if (index < 0) return null
  const previous = roadmap.videos[index - 1]
  const next = roadmap.videos[index + 1]
  const previousContent = (
    <>
      <Icon name="back" />
      <span>{labels.previous}</span>
    </>
  )
  const nextContent = <span>{labels.next}</span>
  const buttonClass = 'ec-btn ec-btn--secondary ec-btn--sm'
  return (
    <>
      {previous ? (
        <Link className={buttonClass} to={videoPath(previous.id)}>
          {previousContent}
        </Link>
      ) : (
        <button className={buttonClass} type="button" disabled>
          {previousContent}
        </button>
      )}
      {next ? (
        <Link className={buttonClass} to={videoPath(next.id)}>
          {nextContent}
        </Link>
      ) : (
        <button className={buttonClass} type="button" disabled>
          {nextContent}
        </button>
      )}
    </>
  )
}

type VideoReactionsProps = { video: VideoWithReaction; readOnly: boolean }

function VideoReactions({ video, readOnly }: VideoReactionsProps) {
  return (
    <ReactionControl
      item={video}
      cacheKey={queryKeys.video(video.id)}
      react={(choice) => (choice === 'like' ? likeVideo(video.id) : dislikeVideo(video.id))}
      readOnly={readOnly}
    />
  )
}

type LinkedQuestionsProps = { videoId: number; isAdmin: boolean }

function LinkedQuestions({ videoId, isAdmin }: LinkedQuestionsProps) {
  const questionsQuery = useQuery({
    queryKey: queryKeys.videoQuestions(videoId),
    queryFn: () => listVideoQuestions(videoId),
  })
  const profileQuery = useQuery({ queryKey: queryKeys.myProfile, queryFn: getMyProfile, enabled: !isAdmin })
  const profile = profileQuery.data

  return (
    <section className="ec-stack" style={gap(12)}>
      <h2 className="ec-h2">{labels.linkedQuestionsTitle}</h2>
      {questionsQuery.isPending ? (
        <span className="ec-skel ec-skel--block" aria-busy="true" aria-label={ptBR.states.loading} />
      ) : questionsQuery.isError ? (
        <ApiErrorState error={questionsQuery.error} onRetry={() => void questionsQuery.refetch()} />
      ) : questionsQuery.data.length === 0 ? (
        <p className="ec-subtle">{labels.noLinkedQuestions}</p>
      ) : (
        <ul className="ec-list">
          {questionsQuery.data.map((question) => (
            <LinkedQuestionRow
              key={question.id}
              question={question}
              status={profile ? questionStatusOf(profile, question.id) : null}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

type LinkedQuestionRowProps = { question: Question; status: QuestionStatus | null }

function LinkedQuestionRow({ question, status }: LinkedQuestionRowProps) {
  return (
    <li>
      <Link className="ec-li" to={questionPath(question.id)}>
        <span className="ec-li__body">
          <span className="ec-li__title" style={{ fontSize: 14 }}>
            {question.title}
          </span>
          <span className="ec-li__meta">{questionOrigin(question)}</span>
        </span>
        {status && <QuestionStatusMark status={status} />}
      </Link>
    </li>
  )
}

function QuestionStatusMark({ status }: { status: QuestionStatus }) {
  if (status.kind === 'solved') return <Verdict verdict="Accepted" />
  if (status.kind === 'tried' && status.lastVerdict !== null) return <Verdict verdict={status.lastVerdict} />
  return <span className="ec-cap ec-subtle">{status.kind === 'tried' ? labels.tried : labels.untried}</span>
}
