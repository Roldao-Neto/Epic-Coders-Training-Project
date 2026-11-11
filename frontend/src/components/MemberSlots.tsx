import type { Member } from '@/api/types'
import { gap } from '@/components/gap'
import { Icon } from '@/components/Icon'
import { ManagerBadge } from '@/components/MemberBadges'
import { orderedMembers } from '@/components/members'
import { initialsOf } from '@/components/userName'
import { ptBR } from '@/i18n/pt-BR'

const slotListStyle = { ...gap(4), listStyle: 'none', padding: 0 }

type MemberSlotsProps = {
  members: Member[]
  managerId: number
  capacity?: number
  limit?: number
}

export function MemberSlots({ members, managerId, capacity, limit }: MemberSlotsProps) {
  const ordered = orderedMembers(members, managerId)
  const shown = limit === undefined ? ordered : ordered.slice(0, limit)
  const freeSlotCount = capacity === undefined ? 0 : Math.max(capacity - members.length, 0)
  return (
    <ul className="ec-stack" style={slotListStyle}>
      {shown.map((member) => (
        <li className="ec-slot" key={member.id}>
          <span className="ec-avatar ec-avatar--sm" aria-hidden="true">
            {initialsOf(member.username)}
          </span>
          <span className="ec-sm ec-grow">{member.username}</span>
          {member.id === managerId && <ManagerBadge />}
        </li>
      ))}
      {Array.from({ length: freeSlotCount }, (_, index) => (
        <li className="ec-slot ec-slot--free" key={`free-${index}`}>
          <Icon name="plus" size="sm" />
          <span className="ec-sm">{ptBR.members.freeSlot}</span>
        </li>
      ))}
    </ul>
  )
}
