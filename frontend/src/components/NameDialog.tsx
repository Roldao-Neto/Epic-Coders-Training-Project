import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useId } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { describedBy } from '@/components/describedBy'
import { FieldError } from '@/components/FieldError'
import type { IconName } from '@/components/Icon'
import { Modal } from '@/components/Modal'
import { ptBR } from '@/i18n/pt-BR'

export const nameMaxLength = 64

const nameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, ptBR.dialogs.validation.nameRequired)
    .max(nameMaxLength, ptBR.dialogs.validation.nameTooLong(nameMaxLength)),
})

type NameDialogLabels = { title: string; label: string; confirm: string }

type NameDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  labels: NameDialogLabels
  initialName?: string
  confirmIcon?: IconName
  onSubmit: (name: string) => void
  pending?: boolean
  error?: unknown
}

export function NameDialog({
  open,
  onOpenChange,
  labels,
  initialName = '',
  confirmIcon,
  onSubmit,
  pending,
  error,
}: NameDialogProps) {
  const fieldId = useId()
  const hintId = `${fieldId}-hint`
  const errorId = `${fieldId}-error`
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ resolver: zodResolver(nameSchema), defaultValues: { name: initialName } })

  useEffect(() => {
    if (open) reset({ name: initialName })
  }, [open, initialName, reset])

  const nameError = errors.name?.message

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={labels.title}
      confirmLabel={labels.confirm}
      confirmIcon={confirmIcon}
      onSubmit={handleSubmit(({ name }) => onSubmit(name))}
      pending={pending}
      error={error}
    >
      <div className="ec-field">
        <label className="ec-label" htmlFor={fieldId}>
          {labels.label}
        </label>
        <input
          className="ec-input"
          id={fieldId}
          type="text"
          autoComplete="off"
          aria-invalid={nameError ? true : undefined}
          aria-describedby={describedBy(hintId, nameError && errorId)}
          {...register('name')}
        />
        <span className="ec-hint" id={hintId}>
          {ptBR.dialogs.nameHint(nameMaxLength)}
        </span>
        <FieldError id={errorId} message={nameError} />
      </div>
    </Modal>
  )
}
