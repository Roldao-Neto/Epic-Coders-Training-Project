import { useEffect, useId } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Modal } from '@/components/Modal'
import { ptBR } from '@/i18n/pt-BR'

export type CommunityKind = 'team' | 'group'

type DisbandDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  kind: CommunityKind
  name: string
  memberCount: number
  onSubmit: () => void
  pending?: boolean
  error?: unknown
}

export function DisbandDialog({
  open,
  onOpenChange,
  kind,
  name,
  memberCount,
  onSubmit,
  pending,
  error,
}: DisbandDialogProps) {
  const fieldId = useId()
  const labels = kind === 'team' ? ptBR.dialogs.disbandTeam : ptBR.dialogs.disbandGroup
  const { register, control, reset, handleSubmit } = useForm({ defaultValues: { confirmation: '' } })
  const confirmation = useWatch({ control, name: 'confirmation' })

  useEffect(() => {
    if (open) reset({ confirmation: '' })
  }, [open, reset])

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={labels.title(name)}
      description={
        <>
          {labels.text(memberCount)} <strong style={{ color: 'var(--ink)' }}>{ptBR.dialogs.irreversible}</strong>
        </>
      }
      confirmLabel={labels.confirm}
      destructive
      icon="trash"
      confirmIcon="trash"
      confirmDisabled={confirmation !== name}
      onSubmit={handleSubmit(() => onSubmit())}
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
          placeholder={name}
          {...register('confirmation')}
        />
      </div>
    </Modal>
  )
}
