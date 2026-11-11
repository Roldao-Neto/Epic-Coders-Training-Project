import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { deleteQuestion, dislikeQuestion, getQuestion, getQuestionMetrics, likeQuestion, recordAttempt } from '@/api/questions'
import { queryKeys } from '@/api/queryKeys'
import type { Me, Question, Reaction, Verdict as VerdictName } from '@/api/types'
import { getMyProfile } from '@/api/users'
import { useSession } from '@/auth/session'
import { useTopbar } from '@/components/AppFrame'
import { ApiErrorState } from '@/components/ApiErrorState'
import { AuthorActions } from '@/components/AuthorActions'
import { canModifyAuthored, parseRouteId } from '@/components/authorship'
import { QuestionKindBadges } from '@/components/Badges'
import { gap } from '@/components/gap'
import { httpUrl } from '@/components/httpUrl'
import { Icon, type IconName } from '@/components/Icon'
import { PageState } from '@/components/PageState'
import { questionEditPath, questionsPath, videoPath } from '@/components/paths'
import { questionStatusOf, type QuestionStatus } from '@/components/questionStatus'
import { ReactionControl } from '@/components/ReactionControl'
import { retryUnlessNotFound } from '@/components/retryUnlessNotFound'
import { useToast } from '@/components/useToast'
import { Verdict } from '@/components/Verdict'
import { VerdictChart } from '@/components/VerdictChart'
import { VerdictPicker } from '@/components/VerdictPicker'
import { verdictInfo } from '@/components/verdicts'
import { videoQuery } from '@/components/videoAccess'
import { VideoPlayer } from '@/components/VideoPlayer'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.questionDetail

type QuestionWithReaction = Question & Partial<Pick<Reaction, 'liked' | 'disliked'>>

export function QuestionDetailPage() {
  const questionId = parseRouteId(useParams().id)
  const sessionQuery = useSession()
  const detailQuery = useQuery({
    queryKey: queryKeys.question(questionId ?? 0),
    queryFn: (): Promise<QuestionWithReaction> => getQuestion(questionId ?? 0),
    retry: retryUnlessNotFound,
    enabled: questionId !== null,
  })
  useTopbar({ title: detailQuery.data?.title ?? labels.title, backTo: questionsPath })

  if (questionId === null) return <PageState headingLevel={1} variant="notFound" />
  if (sessionQuery.isPending || detailQuery.isPending) return <QuestionSkeleton />
  if (detailQuery.isError) {
    return <ApiErrorState headingLevel={1} error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />
  }
  if (!sessionQuery.data) return <PageState headingLevel={1} variant="sessionExpired" />
  return <QuestionDetail question={detailQuery.data} session={sessionQuery.data} />
}

function QuestionSkeleton() {
  return (
    <div className="ec-stack" style={gap(16)} aria-busy="true" aria-label={labels.loading}>
      <span className="ec-skel ec-skel--lg" style={{ width: '50%' }} />
      <span className="ec-skel" style={{ width: '30%' }} />
      <span className="ec-skel ec-skel--block" />
      <span className="ec-sr" role="status">
        {labels.loading}
      </span>
    </div>
  )
}

type QuestionDetailProps = { question: QuestionWithReaction; session: Me }

function QuestionDetail({ question, session }: QuestionDetailProps) {
  const newTabNoteId = useId()
  const isAdmin = session.role === 'admin'
  const statementUrl = question.isExternal ? httpUrl(question.questionPath) : null
  const solutionUrl = question.isExternal && question.solutionPath !== null ? httpUrl(question.solutionPath) : null
  const hasExternalLink = statementUrl !== null || solutionUrl !== null

  return (
    <>
      <div className="ec-page-head">
        <div className="ec-grow">
          <nav className="ec-crumbs" aria-label={ptBR.breadcrumbs.label}>
            <Link to={questionsPath}>{ptBR.nav.questions}</Link>
            <Icon name="chevronRight" />
            <span aria-current="page">{question.title}</span>
          </nav>
          <h1 className="ec-h1">{question.title}</h1>
        </div>
        <div className="ec-row ec-wrap ec-actions" style={gap(8)}>
          {statementUrl !== null && (
            <a
              className="ec-btn ec-btn--primary"
              href={statementUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-describedby={newTabNoteId}
            >
              <Icon name="external" />
              <span>{labels.openStatement}</span>
              <span className="ec-sr">{labels.newTab}</span>
            </a>
          )}
          {canModifyAuthored(session, question) && <QuestionAuthorActions question={question} />}
        </div>
      </div>
      <div className="ec-row ec-wrap" style={{ ...gap(8), margin: '-8px 0 24px' }}>
        <QuestionKindBadges question={question} />
        <span className="ec-mono ec-subtle app-break">{labels.meta(question.id, question.questionPath)}</span>
      </div>
      <div className="ec-grid-main">
        <div className="ec-stack" style={gap(24)}>
          {!isAdmin && <AttemptCard question={question} />}
          {question.videoSolutionId !== null && <VideoSolution videoId={question.videoSolutionId} />}
        </div>
        <div className="ec-stack" style={gap(16)}>
          <div className="ec-card ec-stack" style={gap(12)}>
            <h2 className="ec-h3">{labels.materialTitle}</h2>
            <MaterialEntry icon="questions" label={labels.statement} url={statementUrl} path={question.questionPath} />
            {question.solutionPath !== null && (
              <MaterialEntry icon="link" label={labels.solution} url={solutionUrl} path={question.solutionPath} />
            )}
            {hasExternalLink && (
              <span className="ec-cap ec-subtle" id={newTabNoteId}>
                {labels.newTabNote}
              </span>
            )}
            <hr className="ec-hr" />
            <div className="ec-row ec-between">
              <ReactionControl
                item={question}
                cacheKey={queryKeys.question(question.id)}
                react={(choice) => (choice === 'like' ? likeQuestion(question.id) : dislikeQuestion(question.id))}
                readOnly={isAdmin}
              />
            </div>
          </div>
          <QuestionMetrics questionId={question.id} />
        </div>
      </div>
    </>
  )
}

function QuestionAuthorActions({ question }: { question: Question }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  return (
    <AuthorActions
      editTo={questionEditPath(question.id)}
      confirmation={{
        title: ptBR.dialogs.removeQuestion.title(question.title),
        consequence: ptBR.dialogs.removeQuestion.text,
        confirmLabel: ptBR.dialogs.removeQuestion.confirm,
      }}
      remove={() => deleteQuestion(question.id)}
      removedQueryKey={queryKeys.question(question.id)}
      onRemoved={() => {
        void queryClient.invalidateQueries({ queryKey: queryKeys.questions, exact: true })
        toast.success(ptBR.toasts.questionRemoved, question.title)
        void navigate(questionsPath)
      }}
    />
  )
}

type MaterialEntryProps = { icon: IconName; label: string; url: string | null; path: string }

function MaterialEntry({ icon, label, url, path }: MaterialEntryProps) {
  if (url !== null) {
    return (
      <a className="ec-row" style={gap(8)} href={url} target="_blank" rel="noopener noreferrer">
        <Icon name={icon} size="sm" />
        {label}
        <Icon name="external" size="sm" />
        <span className="ec-sr">{labels.newTab}</span>
      </a>
    )
  }
  return (
    <div className="ec-stack" style={gap(2)}>
      <span className="ec-row" style={gap(8)}>
        <Icon name={icon} size="sm" />
        {label}
      </span>
      <span className="ec-mono ec-subtle app-break">{path}</span>
    </div>
  )
}

function AttemptCard({ question }: { question: Question }) {
  const [verdict, setVerdict] = useState<VerdictName | null>(null)
  const queryClient = useQueryClient()
  const toast = useToast()
  const profileQuery = useQuery({ queryKey: queryKeys.myProfile, queryFn: getMyProfile })
  const attemptMutation = useMutation({
    mutationFn: (chosen: VerdictName) => recordAttempt(question.id, chosen),
    onSuccess: (_result, chosen) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.myProfile, exact: true })
      void queryClient.invalidateQueries({ queryKey: queryKeys.questionMetrics(question.id), exact: true })
      toast.success(ptBR.toasts.attemptRecorded, labels.attemptMessage(verdictInfo(chosen).abbreviation, question.title))
      setVerdict(null)
    },
    onError: (error) => toast.error(ptBR.toasts.attemptFailed, error),
  })

  return (
    <form
      className="ec-card ec-stack"
      style={gap(16)}
      aria-label={labels.attemptTitle}
      onSubmit={(event) => {
        event.preventDefault()
        if (verdict !== null) attemptMutation.mutate(verdict)
      }}
    >
      <div className="ec-row ec-between">
        <h2 className="ec-h2">{labels.attemptTitle}</h2>
      </div>
      <div className="ec-row ec-wrap" style={gap(8)}>
        <span className="ec-cap ec-muted">{labels.statusLabel}</span>
        {profileQuery.data ? (
          <AttemptStatus status={questionStatusOf(profileQuery.data, question.id)} />
        ) : (
          <span className="ec-skel" style={{ width: 48 }} aria-hidden="true" />
        )}
      </div>
      <VerdictPicker value={verdict} onChange={setVerdict} disabled={attemptMutation.isPending} />
      <div className="ec-row ec-end">
        <button
          className="ec-btn ec-btn--primary"
          type="submit"
          disabled={verdict === null || attemptMutation.isPending}
          aria-busy={attemptMutation.isPending || undefined}
        >
          <Icon name={attemptMutation.isPending ? 'loader' : 'check'} spin={attemptMutation.isPending} />
          <span>{labels.submitAttempt}</span>
        </button>
      </div>
    </form>
  )
}

function AttemptStatus({ status }: { status: QuestionStatus }) {
  if (status.kind === 'solved') return <Verdict verdict="Accepted" />
  if (status.kind === 'tried' && status.lastVerdict !== null) return <Verdict verdict={status.lastVerdict} />
  return <span className="ec-cap">{status.kind === 'tried' ? labels.tried : labels.untried}</span>
}

function VideoSolution({ videoId }: { videoId: number }) {
  const videoSolutionQuery = useQuery(videoQuery(videoId))
  const video = videoSolutionQuery.data
  return (
    <section className="ec-stack" style={gap(12)}>
      <h2 className="ec-h2">{labels.videoSolutionTitle}</h2>
      {videoSolutionQuery.isPending ? (
        <span className="ec-skel ec-skel--block" aria-busy="true" aria-label={ptBR.states.loading} />
      ) : video ? (
        <>
          <VideoPlayer url={video.url} title={video.title} />
          <Link className="ec-row" style={gap(8)} to={videoPath(video.id)}>
            <Icon name="video" size="sm" />
            {labels.openVideoPage}
          </Link>
        </>
      ) : (
        <p className="ec-subtle">{labels.videoSolutionUnavailable}</p>
      )}
    </section>
  )
}

function QuestionMetrics({ questionId }: { questionId: number }) {
  const metricsQuery = useQuery({
    queryKey: queryKeys.questionMetrics(questionId),
    queryFn: () => getQuestionMetrics(questionId),
  })
  if (metricsQuery.isPending) {
    return <span className="ec-skel ec-skel--block" aria-busy="true" aria-label={ptBR.states.loading} />
  }
  if (metricsQuery.isError) {
    return (
      <div className="ec-card">
        <p className="ec-subtle">{labels.metricsError}</p>
      </div>
    )
  }
  return <VerdictChart title={labels.metricsTitle} metric={metricsQuery.data} />
}
