import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useId } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import type { RoadmapInput } from '@/api/types'
import { describedBy } from '@/components/describedBy'
import { FieldError } from '@/components/FieldError'
import { Modal } from '@/components/Modal'
import { ptBR } from '@/i18n/pt-BR'

export const roadmapTitleMaxLength = 200

const roadmapSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, ptBR.dialogs.validation.titleRequired)
    .max(roadmapTitleMaxLength, ptBR.dialogs.validation.nameTooLong(roadmapTitleMaxLength)),
  isOpenAccess: z.boolean(),
})

const labels = ptBR.dialogs.roadmap

type RoadmapDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  roadmap: RoadmapInput
  editing?: boolean
  onSubmit: (input: RoadmapInput) => void
  pending?: boolean
  error?: unknown
}

export function RoadmapDialog({
  open,
  onOpenChange,
  roadmap,
  editing = false,
  onSubmit,
  pending,
  error,
}: RoadmapDialogProps) {
  const fieldId = useId()
  const hintId = `${fieldId}-hint`
  const errorId = `${fieldId}-error`
  const { title, isOpenAccess, parentId, position } = roadmap
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ resolver: zodResolver(roadmapSchema), defaultValues: { title, isOpenAccess } })

  useEffect(() => {
    if (open) reset({ title, isOpenAccess })
  }, [open, title, isOpenAccess, reset])

  const titleError = errors.title?.message
  const isChild = parentId !== null
  const dialogTitle = editing ? labels.editTitle : isChild ? labels.createChildTitle : labels.createTitle
  const confirmLabel = editing ? labels.editConfirm : isChild ? labels.createChildConfirm : labels.createConfirm

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={dialogTitle}
      confirmLabel={confirmLabel}
      confirmIcon={editing ? 'check' : 'plus'}
      onSubmit={handleSubmit((values) => onSubmit({ ...values, parentId, position }))}
      pending={pending}
      error={error}
    >
      <div className="ec-field">
        <label className="ec-label" htmlFor={fieldId}>
          {labels.titleLabel}
        </label>
        <input
          className="ec-input"
          id={fieldId}
          type="text"
          autoComplete="off"
          aria-invalid={titleError ? true : undefined}
          aria-describedby={describedBy(hintId, titleError && errorId)}
          {...register('title')}
        />
        <span className="ec-hint" id={hintId}>
          {ptBR.dialogs.nameHint(roadmapTitleMaxLength)}
        </span>
        <FieldError id={errorId} message={titleError} />
      </div>
      <label className="ec-check">
        <input type="checkbox" {...register('isOpenAccess')} />
        {labels.openAccess}
      </label>
    </Modal>
  )
}
