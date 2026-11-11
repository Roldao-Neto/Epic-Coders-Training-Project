import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useId } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { describedBy } from '@/components/describedBy'
import { FieldError } from '@/components/FieldError'
import { Modal } from '@/components/Modal'
import { ptBR } from '@/i18n/pt-BR'

export const rejectionReasonMaxLength = 500

const labels = ptBR.dialogs.rejectVideo

const rejectionSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, labels.validation.required)
    .max(rejectionReasonMaxLength, labels.validation.tooLong(rejectionReasonMaxLength)),
})

const emptyReason = { reason: '' }

type RejectVideoDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  videoTitle: string
  onReject: (reason: string) => void
  pending?: boolean
  error?: unknown
}

export function RejectVideoDialog({
  open,
  onOpenChange,
  videoTitle,
  onReject,
  pending,
  error,
}: RejectVideoDialogProps) {
  const fieldId = useId()
  const hintId = `${fieldId}-hint`
  const errorId = `${fieldId}-error`
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ resolver: zodResolver(rejectionSchema), defaultValues: emptyReason })

  useEffect(() => {
    if (open) reset(emptyReason)
  }, [open, reset])

  const reasonError = errors.reason?.message

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={labels.title(videoTitle)}
      description={
        <>
          {labels.textBefore}
          <strong style={{ color: 'var(--ink)' }}>{labels.textStrong}</strong>
          {labels.textAfter}
        </>
      }
      confirmLabel={labels.confirm}
      onSubmit={handleSubmit(({ reason }) => onReject(reason))}
      destructive
      icon="close"
      confirmIcon="close"
      pending={pending}
      error={error}
    >
      <div className="ec-field">
        <label className="ec-label" htmlFor={fieldId}>
          {labels.reasonLabel}
        </label>
        <textarea
          className="ec-textarea"
          id={fieldId}
          rows={3}
          aria-invalid={reasonError ? true : undefined}
          aria-describedby={describedBy(hintId, reasonError && errorId)}
          {...register('reason')}
        />
        <span className="ec-hint" id={hintId}>
          {labels.reasonHint}
        </span>
        <FieldError id={errorId} message={reasonError} />
      </div>
    </Modal>
  )
}
