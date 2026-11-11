import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useMemo, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { apiErrorMessage } from '@/api/http'
import type { VideoInput } from '@/api/types'
import { describedBy } from '@/components/describedBy'
import { FieldError } from '@/components/FieldError'
import { formatDuration, parseDuration } from '@/components/format'
import { gap } from '@/components/gap'
import { Icon, type IconName } from '@/components/Icon'
import type { RoadmapOption } from '@/components/roadmapTree'
import { youTubeId } from '@/components/youtube'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.videoForm
const messages = labels.validation

export const videoUrlMaxLength = 2048
export const videoTitleMaxLength = 200
export const videoDurationMaxSeconds = 86400

export type VideoFormValues = VideoInput & { roadmapId: number | null }

function videoFormSchema(requiresRoadmap: boolean) {
  return z.object({
    url: z
      .string()
      .trim()
      .min(1, messages.urlRequired)
      .max(videoUrlMaxLength, messages.tooLong(videoUrlMaxLength))
      .refine((url) => youTubeId(url) !== null, messages.youTubeOnly),
    title: z
      .string()
      .trim()
      .min(1, messages.titleRequired)
      .max(videoTitleMaxLength, messages.tooLong(videoTitleMaxLength)),
    duration: z
      .string()
      .refine((duration) => parseDuration(duration) !== null, messages.durationFormat)
      .refine((duration) => (parseDuration(duration) ?? 0) <= videoDurationMaxSeconds, messages.durationTooLong),
    roadmapId: z.string().refine((roadmapId) => !requiresRoadmap || roadmapId !== '', messages.roadmapRequired),
  })
}

type VideoFormFields = z.input<ReturnType<typeof videoFormSchema>>

type VideoFormProps = {
  initialValues?: Partial<VideoFormValues>
  roadmapOptions?: RoadmapOption[]
  notice?: ReactNode
  submitLabel: string
  submitIcon?: IconName
  pending?: boolean
  error?: unknown
  onSubmit: (values: VideoFormValues) => void
  onCancel: () => void
}

export function VideoForm({
  initialValues = {},
  roadmapOptions,
  notice,
  submitLabel,
  submitIcon,
  pending = false,
  error,
  onSubmit,
  onCancel,
}: VideoFormProps) {
  const fieldId = useId()
  const ids = {
    url: `${fieldId}-url`,
    urlHint: `${fieldId}-url-hint`,
    urlError: `${fieldId}-url-error`,
    title: `${fieldId}-title`,
    titleError: `${fieldId}-title-error`,
    duration: `${fieldId}-duration`,
    durationError: `${fieldId}-duration-error`,
    roadmap: `${fieldId}-roadmap`,
    roadmapError: `${fieldId}-roadmap-error`,
  }
  const showsRoadmap = roadmapOptions !== undefined
  const schema = useMemo(() => videoFormSchema(showsRoadmap), [showsRoadmap])
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<VideoFormFields>({
    resolver: zodResolver(schema),
    defaultValues: {
      url: initialValues.url ?? '',
      title: initialValues.title ?? '',
      duration: initialValues.durationSeconds === undefined ? '' : formatDuration(initialValues.durationSeconds),
      roadmapId: initialValues.roadmapId == null ? '' : String(initialValues.roadmapId),
    },
  })

  function submit(fields: VideoFormFields) {
    if (pending) return
    onSubmit({
      url: fields.url.trim(),
      title: fields.title.trim(),
      durationSeconds: parseDuration(fields.duration) ?? 0,
      roadmapId: fields.roadmapId === '' ? null : Number(fields.roadmapId),
    })
  }

  const urlError = errors.url?.message
  const titleError = errors.title?.message
  const durationError = errors.duration?.message
  const roadmapError = errors.roadmapId?.message
  const errorText = error ? apiErrorMessage(error) : undefined
  const shownSubmitIcon = pending ? 'loader' : submitIcon
  const invalid = (message: string | undefined) => (message ? true : undefined)

  return (
    <form className="ec-card ec-stack" style={gap(20)} noValidate onSubmit={handleSubmit(submit)}>
      {notice}
      <div className="ec-field">
        <label className="ec-label" htmlFor={ids.url}>
          {labels.urlLabel}
        </label>
        <input
          className="ec-input ec-input--mono"
          id={ids.url}
          type="text"
          inputMode="url"
          autoComplete="off"
          placeholder={labels.urlPlaceholder}
          aria-invalid={invalid(urlError)}
          aria-describedby={describedBy(ids.urlHint, urlError && ids.urlError)}
          {...register('url')}
        />
        <span className="ec-hint" id={ids.urlHint}>
          {labels.urlHint}
        </span>
        <FieldError id={ids.urlError} message={urlError} />
      </div>
      <div className="ec-field">
        <label className="ec-label" htmlFor={ids.title}>
          {labels.titleLabel}
        </label>
        <input
          className="ec-input"
          id={ids.title}
          type="text"
          autoComplete="off"
          placeholder={labels.titlePlaceholder}
          aria-invalid={invalid(titleError)}
          aria-describedby={describedBy(titleError && ids.titleError)}
          {...register('title')}
        />
        <FieldError id={ids.titleError} message={titleError} />
      </div>
      <div className="ec-grid-2" style={{ gap: 16 }}>
        <div className="ec-field">
          <label className="ec-label" htmlFor={ids.duration}>
            {labels.durationLabel}
          </label>
          <input
            className="ec-input ec-input--mono"
            id={ids.duration}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder={labels.durationPlaceholder}
            aria-invalid={invalid(durationError)}
            aria-describedby={describedBy(durationError && ids.durationError)}
            {...register('duration')}
          />
          <FieldError id={ids.durationError} message={durationError} />
        </div>
        {showsRoadmap && (
          <div className="ec-field">
            <label className="ec-label" htmlFor={ids.roadmap}>
              {labels.roadmapLabel}
            </label>
            <div className="ec-select-wrap">
              <select
                className="ec-select"
                id={ids.roadmap}
                aria-invalid={invalid(roadmapError)}
                aria-describedby={describedBy(roadmapError && ids.roadmapError)}
                {...register('roadmapId')}
              >
                <option value="">{labels.roadmapPlaceholder}</option>
                {roadmapOptions.map((option) => (
                  <option key={option.id} value={String(option.id)}>
                    {option.label}
                  </option>
                ))}
              </select>
              <Icon name="chevronDown" size="sm" />
            </div>
            <FieldError id={ids.roadmapError} message={roadmapError} />
          </div>
        )}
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
          {shownSubmitIcon && <Icon name={shownSubmitIcon} spin={pending} />}
          <span>{submitLabel}</span>
        </button>
      </div>
    </form>
  )
}
