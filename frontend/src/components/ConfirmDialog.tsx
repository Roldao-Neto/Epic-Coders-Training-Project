import type { ReactNode, RefObject } from 'react'
import type { IconName } from '@/components/Icon'
import { Modal } from '@/components/Modal'

type ConfirmDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  consequence: ReactNode
  confirmLabel: string
  onConfirm: () => void
  icon?: IconName
  pending?: boolean
  error?: unknown
  returnFocus?: RefObject<HTMLElement | null>
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  consequence,
  confirmLabel,
  onConfirm,
  icon = 'trash',
  pending,
  error,
  returnFocus,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={consequence}
      confirmLabel={confirmLabel}
      onSubmit={() => onConfirm()}
      destructive
      icon={icon}
      confirmIcon={icon}
      pending={pending}
      error={error}
      returnFocus={returnFocus}
    />
  )
}
