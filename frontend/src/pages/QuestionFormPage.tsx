import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId } from 'react'
import { useForm, useWatch, type Resolver } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router'
import { z } from 'zod'
import { apiErrorMessage } from '@/api/http'
import { createQuestion, getQuestion, linkQuestionVideo, updateQuestion } from '@/api/questions'
import { queryKeys } from '@/api/queryKeys'
import type { Question, QuestionInput, Video } from '@/api/types'
import { listVideos } from '@/api/videos'
import { useSession } from '@/auth/session'
import { useTopbar } from '@/components/AppFrame'
import { ApiErrorState } from '@/components/ApiErrorState'
import { canModifyAuthored, parseRouteId } from '@/components/authorship'
import { describedBy } from '@/components/describedBy'
import { FieldError } from '@/components/FieldError'
import { gap } from '@/components/gap'
import { httpUrl } from '@/components/httpUrl'
import { Icon } from '@/components/Icon'
import { LoadingList } from '@/components/LoadingList'
import { PageState } from '@/components/PageState'
import { questionPath, questionsPath } from '@/components/paths'
import { retryUnlessNotFound } from '@/components/retryUnlessNotFound'
import { useToast } from '@/components/useToast'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.questionForm
const messages = labels.validation

const questionTitleMaxLength = 200
const questionPathMaxLength = 2048

type Origin = 'internal' | 'external'

const uriSchemePrefix = /^[a-zA-Z][a-zA-Z0-9+.-]*:/

function pathIssue(path: string, origin: Origin): string | null {
  if (path === '') return null
  if (origin === 'external') return httpUrl(path) === null ? messages.externalUrl : null
  if (uriSchemePrefix.test(path)) return messages.internalScheme
  if (path.split(/[/\\]/).includes('..')) return messages.internalParent
  return null
}

function pathSchema(origin: Origin) {
  return z
    .string()
    .trim()
    .max(questionPathMaxLength, messages.tooLong(questionPathMaxLength))
    .superRefine((path, context) => {
      const issue = pathIssue(path, origin)
      if (issue !== null) context.addIssue({ code: 'custom', message: issue })
    })
}

function questionFormSchema(origin: Origin) {
  return z.object({
    title: z
      .string()
      .trim()
      .min(1, messages.titleRequired)
      .max(questionTitleMaxLength, messages.tooLong(questionTitleMaxLength)),
    origin: z.enum(['internal', 'external']),
    questionPath: pathSchema(origin).pipe(z.string().min(1, messages.statementRequired)),
    solutionPath: pathSchema(origin),
    videoId: z.string(),
  })
}

type QuestionFormFields = z.input<ReturnType<typeof questionFormSchema>>

const questionFormResolver: Resolver<QuestionFormFields> = (values, context, options) =>
  zodResolver(questionFormSchema(values.origin))(values, context, options)

type QuestionFormValues = QuestionInput & { videoId: number | null }

type SavedQuestion = { question: Question; linkError: unknown }

async function saveThenLink(save: () => Promise<Question>, videoId: number | null, linksVideo: boolean): Promise<SavedQuestion> {
  const question = await save()
  if (!linksVideo) return { question, linkError: null }
  try {
    return { question: await linkQuestionVideo(question.id, videoId), linkError: null }
  } catch (linkError) {
    return { question, linkError }
  }
}

export function QuestionFormPage() {
  const rawId = useParams().id
  const questionId = rawId === undefined ? null : parseRouteId(rawId)
  const isEdit = rawId !== undefined
  const sessionQuery = useSession()
  const videosQuery = useQuery({ queryKey: queryKeys.videos, queryFn: listVideos })
  const detailQuery = useQuery({
    queryKey: queryKeys.question(questionId ?? 0),
    queryFn: () => getQuestion(questionId ?? 0),
    retry: retryUnlessNotFound,
    enabled: questionId !== null,
  })
  useTopbar({
    title: isEdit ? labels.editTitle : labels.newTitle,
    backTo: questionId === null ? questionsPath : questionPath(questionId),
  })

  if (isEdit && questionId === null) return <PageState headingLevel={1} variant="notFound" />
  if (sessionQuery.isPending || videosQuery.isPending || (isEdit && detailQuery.isPending)) return <LoadingList />
  if (isEdit && detailQuery.isError) {
    return <ApiErrorState headingLevel={1} error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />
  }
  if (videosQuery.isError) {
    return <ApiErrorState headingLevel={1} error={videosQuery.error} onRetry={() => void videosQuery.refetch()} />
  }
  if (!sessionQuery.data) return <PageState headingLevel={1} variant="sessionExpired" />
  const approvedVideos = videosQuery.data.filter((video) => video.status === 'Approved')
  if (!isEdit) return <QuestionEditor videos={approvedVideos} />
  if (!detailQuery.data) return <LoadingList />
  if (!canModifyAuthored(sessionQuery.data, detailQuery.data)) {
    return <PageState headingLevel={1} variant="forbidden" text={labels.forbiddenText} />
  }
  return <QuestionEditor question={detailQuery.data} videos={approvedVideos} />
}

type QuestionEditorProps = { question?: Question; videos: Video[] }

function QuestionEditor({ question, videos }: QuestionEditorProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()
  const previousVideoId = question?.videoSolutionId ?? null
  const cancelPath = question ? questionPath(question.id) : questionsPath

  const saveMutation = useMutation({
    mutationFn: ({ videoId, ...input }: QuestionFormValues) =>
      question
        ? saveThenLink(() => updateQuestion(question.id, input), videoId, videoId !== previousVideoId)
        : saveThenLink(() => createQuestion(input), videoId, videoId !== null),
    onSuccess: ({ question: saved, linkError }: SavedQuestion) => {
      queryClient.setQueryData(queryKeys.question(saved.id), saved)
      void queryClient.invalidateQueries({ queryKey: queryKeys.questions, exact: true })
      for (const videoId of new Set([previousVideoId, saved.videoSolutionId])) {
        if (videoId !== null) void queryClient.invalidateQueries({ queryKey: queryKeys.videoQuestions(videoId) })
      }
      toast.success(question ? ptBR.toasts.questionUpdated : ptBR.toasts.questionCreated, saved.title)
      if (linkError) toast.error(ptBR.toasts.videoLinkFailed, linkError)
      void navigate(questionPath(saved.id))
    },
  })

  return (
    <>
      <div className="ec-page-head">
        <div className="ec-grow">
          <nav className="ec-crumbs" aria-label={ptBR.breadcrumbs.label}>
            <Link to={questionsPath}>{ptBR.nav.questions}</Link>
            {question && (
              <>
                <Icon name="chevronRight" />
                <Link to={questionPath(question.id)}>{question.title}</Link>
              </>
            )}
            <Icon name="chevronRight" />
            <span aria-current="page">{question ? labels.editCrumb : labels.newCrumb}</span>
          </nav>
          <h1 className="ec-h1">{question ? labels.editTitle : labels.newTitle}</h1>
          <p className="ec-lead">{labels.lead}</p>
        </div>
      </div>
      <div className="app-form-column">
        <QuestionForm
          question={question}
          videos={videos}
          pending={saveMutation.isPending}
          error={saveMutation.error}
          onSubmit={(values) => {
            if (!saveMutation.isPending) saveMutation.mutate(values)
          }}
          onCancel={() => void navigate(cancelPath)}
        />
      </div>
    </>
  )
}

type QuestionFormProps = {
  question?: Question
  videos: Video[]
  pending: boolean
  error: unknown
  onSubmit: (values: QuestionFormValues) => void
  onCancel: () => void
}

function QuestionForm({ question, videos, pending, error, onSubmit, onCancel }: QuestionFormProps) {
  const fieldId = useId()
  const ids = {
    title: `${fieldId}-title`,
    titleError: `${fieldId}-title-error`,
    statement: `${fieldId}-statement`,
    statementError: `${fieldId}-statement-error`,
    pathHint: `${fieldId}-path-hint`,
    solution: `${fieldId}-solution`,
    solutionError: `${fieldId}-solution-error`,
    video: `${fieldId}-video`,
  }
  const {
    register,
    handleSubmit,
    control,
    trigger,
    formState: { errors, isSubmitted },
  } = useForm<QuestionFormFields>({
    resolver: questionFormResolver,
    defaultValues: {
      title: question?.title ?? '',
      origin: question?.isExternal ? 'external' : 'internal',
      questionPath: question?.questionPath ?? '',
      solutionPath: question?.solutionPath ?? '',
      videoId: question?.videoSolutionId == null ? '' : String(question.videoSolutionId),
    },
  })
  const origin = useWatch({ control, name: 'origin' })
  const isExternal = origin === 'external'
  useEffect(() => {
    if (isSubmitted) void trigger(['questionPath', 'solutionPath'])
  }, [origin, isSubmitted, trigger])

  function submit(fields: QuestionFormFields) {
    const solutionPath = fields.solutionPath.trim()
    onSubmit({
      title: fields.title.trim(),
      isExternal: fields.origin === 'external',
      questionPath: fields.questionPath.trim(),
      solutionPath: solutionPath === '' ? null : solutionPath,
      videoId: fields.videoId === '' ? null : Number(fields.videoId),
    })
  }

  const titleError = errors.title?.message
  const statementError = errors.questionPath?.message
  const solutionError = errors.solutionPath?.message
  const errorText = error ? apiErrorMessage(error) : undefined
  const invalid = (message: string | undefined) => (message ? true : undefined)
  const originOptions: { value: Origin; title: string; text: string }[] = [
    { value: 'internal', title: labels.internal, text: labels.internalText },
    { value: 'external', title: labels.external, text: labels.externalText },
  ]

  return (
    <form className="ec-card ec-stack" style={gap(20)} noValidate onSubmit={handleSubmit(submit)}>
      <div className="ec-field">
        <label className="ec-label" htmlFor={ids.title}>
          {labels.titleLabel}
        </label>
        <input
          className="ec-input"
          id={ids.title}
          type="text"
          autoComplete="off"
          aria-invalid={invalid(titleError)}
          aria-describedby={describedBy(titleError && ids.titleError)}
          {...register('title')}
        />
        <FieldError id={ids.titleError} message={titleError} />
      </div>
      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className="ec-label mb-2 p-0">{labels.originLegend}</legend>
        <div className="ec-vpick">
          {originOptions.map((option) => (
            <label key={option.value} className="ec-vopt">
              <input
                className="ec-sr"
                type="radio"
                value={option.value}
                {...register('origin')}
              />
              <span className="ec-stack" style={gap(2)}>
                <span className="ec-h3 app-option-title">{option.title}</span>
                <span className="ec-cap ec-muted">{option.text}</span>
              </span>
              <Icon name="check" />
            </label>
          ))}
        </div>
      </fieldset>
      <div className="ec-field">
        <label className="ec-label" htmlFor={ids.statement}>
          {labels.statementLabel}
        </label>
        <input
          className="ec-input ec-input--mono"
          id={ids.statement}
          type="text"
          inputMode={isExternal ? 'url' : undefined}
          autoComplete="off"
          placeholder={isExternal ? labels.externalPlaceholder : labels.internalStatementPlaceholder}
          aria-invalid={invalid(statementError)}
          aria-describedby={describedBy(ids.pathHint, statementError && ids.statementError)}
          {...register('questionPath')}
        />
        <span className="ec-hint" id={ids.pathHint}>
          {isExternal ? labels.externalHint : labels.internalHint}
        </span>
        <FieldError id={ids.statementError} message={statementError} />
      </div>
      <div className="ec-field">
        <label className="ec-label" htmlFor={ids.solution}>
          {labels.solutionLabel}
        </label>
        <input
          className="ec-input ec-input--mono"
          id={ids.solution}
          type="text"
          inputMode={isExternal ? 'url' : undefined}
          autoComplete="off"
          placeholder={isExternal ? labels.externalPlaceholder : labels.internalSolutionPlaceholder}
          aria-invalid={invalid(solutionError)}
          aria-describedby={describedBy(ids.pathHint, solutionError && ids.solutionError)}
          {...register('solutionPath')}
        />
        <FieldError id={ids.solutionError} message={solutionError} />
      </div>
      <div className="ec-field">
        <label className="ec-label" htmlFor={ids.video}>
          {labels.videoLabel}
        </label>
        <div className="ec-select-wrap">
          <select className="ec-select" id={ids.video} {...register('videoId')}>
            <option value="">{labels.noVideo}</option>
            {videos.map((video) => (
              <option key={video.id} value={String(video.id)}>
                {video.title}
              </option>
            ))}
          </select>
          <Icon name="chevronDown" size="sm" />
        </div>
      </div>
      {errorText && (
        <div className="ec-alert ec-b-danger" role="alert">
          <Icon name="alertCircle" />
          <div className="ec-alert__msg">{errorText}</div>
        </div>
      )}
      <div className="ec-row ec-end ec-wrap" style={gap(8)}>
        <button className="ec-btn ec-btn--ghost" type="button" onClick={onCancel} disabled={pending}>
          <span>{labels.cancel}</span>
        </button>
        <button className="ec-btn ec-btn--primary" type="submit" aria-busy={pending || undefined}>
          <Icon name={pending ? 'loader' : 'check'} spin={pending} />
          <span>{labels.save}</span>
        </button>
      </div>
    </form>
  )
}
