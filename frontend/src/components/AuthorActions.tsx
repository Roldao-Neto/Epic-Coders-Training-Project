import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Icon } from '@/components/Icon'
import { ptBR } from '@/i18n/pt-BR'

type RemoveConfirmation = { title: string; consequence: ReactNode; confirmLabel: string }

type EditAction = { editTo: string; onEdit?: never } | { onEdit: () => void; editTo?: never }

type AuthorActionsProps = EditAction & {
  confirmation: RemoveConfirmation
  remove: () => Promise<void>
  onRemoved: () => void
  removedQueryKey: QueryKey
  small?: boolean
}

export function AuthorActions({
  editTo,
  onEdit,
  confirmation,
  remove,
  onRemoved,
  removedQueryKey,
  small = false,
}: AuthorActionsProps) {
  const [confirming, setConfirming] = useState(false)
  const queryClient = useQueryClient()
  const removed = useRef(false)
  const removedKey = useRef(removedQueryKey)

  useEffect(
    () => () => {
      if (removed.current) queryClient.removeQueries({ queryKey: removedKey.current })
    },
    [queryClient],
  )

  const removeMutation = useMutation({
    mutationFn: remove,
    onSuccess: () => {
      removed.current = true
      setConfirming(false)
      onRemoved()
    },
  })

  const sizeClass = small ? ' ec-btn--sm' : ''
  return (
    <>
      {editTo === undefined ? (
        <button className={`ec-btn ec-btn--secondary${sizeClass}`} type="button" onClick={onEdit}>
          <Icon name="rename" />
          <span>{ptBR.authorActions.edit}</span>
        </button>
      ) : (
        <Link className={`ec-btn ec-btn--secondary${sizeClass}`} to={editTo}>
          <Icon name="rename" />
          <span>{ptBR.authorActions.edit}</span>
        </Link>
      )}
      <button className={`ec-btn ec-btn--danger-quiet${sizeClass}`} type="button" onClick={() => setConfirming(true)}>
        <Icon name="trash" />
        <span>{ptBR.authorActions.remove}</span>
      </button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={(open) => {
          setConfirming(open)
          if (!open) removeMutation.reset()
        }}
        title={confirmation.title}
        consequence={confirmation.consequence}
        confirmLabel={confirmation.confirmLabel}
        onConfirm={() => removeMutation.mutate()}
        pending={removeMutation.isPending}
        error={removeMutation.error}
      />
    </>
  )
}
