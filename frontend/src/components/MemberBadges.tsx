import { Icon } from '@/components/Icon'
import { ptBR } from '@/i18n/pt-BR'

export function ManagerBadge() {
  return (
    <span className="ec-badge ec-b-brand">
      <Icon name="manager" />
      {ptBR.members.manager}
    </span>
  )
}

type MemberBadgeProps = { kind: 'team' | 'group' }

export function MemberBadge({ kind }: MemberBadgeProps) {
  return (
    <span className="ec-badge ec-b-success">
      <Icon name="check" />
      {kind === 'team' ? ptBR.teams.yours : ptBR.groups.yours}
    </span>
  )
}
