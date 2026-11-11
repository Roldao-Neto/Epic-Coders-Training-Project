import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useId } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import type { Member } from '@/api/types'
import { describedBy } from '@/components/describedBy'
import { FieldError } from '@/components/FieldError'
import { Icon } from '@/components/Icon'
import { Modal } from '@/components/Modal'
import { ptBR } from '@/i18n/pt-BR'

const managerRequired = ptBR.dialogs.validation.managerRequired

const transferSchema = z.object({
  userId: z.coerce.number({ error: managerRequired }).int(managerRequired).positive(managerRequired),
})

type TransferManagerDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  description: string
  members: Member[]
  managerId: number
  onSubmit: (userId: number) => void
  pending?: boolean
  error?: unknown
}

export function TransferManagerDialog({
  open,
  onOpenChange,
  description,
  members,
  managerId,
  onSubmit,
  pending,
  error,
}: TransferManagerDialogProps) {
  const fieldId = useId()
  const errorId = `${fieldId}-error`
  const candidates = members.filter((member) => member.id !== managerId)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ resolver: zodResolver(transferSchema), defaultValues: { userId: '' } })

  useEffect(() => {
    if (open) reset({ userId: '' })
  }, [open, reset])

  const userIdError = errors.userId?.message
  const labels = ptBR.dialogs.transfer

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={labels.title}
      description={description}
      confirmLabel={labels.confirm}
      confirmIcon="transfer"
      onSubmit={handleSubmit(({ userId }) => onSubmit(userId))}
      pending={pending}
      error={error}
    >
      <div className="ec-field">
        <label className="ec-label" htmlFor={fieldId}>
          {labels.label}
        </label>
        <div className="ec-select-wrap">
          <select
            className="ec-select"
            id={fieldId}
            aria-invalid={userIdError ? true : undefined}
            aria-describedby={describedBy(userIdError && errorId)}
            {...register('userId')}
          >
            <option value="" disabled>
              {labels.placeholder}
            </option>
            {candidates.map((member) => (
              <option key={member.id} value={member.id}>
                {member.username}
              </option>
            ))}
          </select>
          <Icon name="chevronDown" size="sm" />
        </div>
        <FieldError id={errorId} message={userIdError} />
      </div>
    </Modal>
  )
}
