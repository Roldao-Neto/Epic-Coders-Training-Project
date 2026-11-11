import { Icon } from '@/components/Icon'
import { ptBR } from '@/i18n/pt-BR'

type SaveOrderButtonProps = {
  isDirty: boolean
  pending: boolean
  onSave: () => void
  variant: 'primary' | 'secondary'
}

export function SaveOrderButton({ isDirty, pending, onSave, variant }: SaveOrderButtonProps) {
  return (
    <button
      className={`ec-btn ec-btn--${variant}`}
      type="button"
      disabled={!isDirty || pending}
      aria-busy={pending || undefined}
      onClick={onSave}
    >
      <Icon name={pending ? 'loader' : 'check'} spin={pending} />
      <span>{ptBR.roadmaps.saveOrder}</span>
    </button>
  )
}
