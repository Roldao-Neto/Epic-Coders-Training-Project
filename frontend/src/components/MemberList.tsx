import { Link } from 'react-router'
import type { Member } from '@/api/types'
import { ManagerBadge } from '@/components/MemberBadges'
import { orderedMembers } from '@/components/members'
import { initialsOf } from '@/components/userName'

const memberTitleStyle = { fontSize: 14 }

type MemberListProps = {
  members: Member[]
  managerId: number
  metaOf?: (member: Member) => string | undefined
  linkTo?: (member: Member) => string
}

export function MemberList({ members, managerId, metaOf, linkTo }: MemberListProps) {
  return (
    <ul className="ec-list">
      {orderedMembers(members, managerId).map((member) => {
        const meta = metaOf?.(member)
        const rowContent = (
          <>
            <span className="ec-avatar" aria-hidden="true">
              {initialsOf(member.username)}
            </span>
            <span className="ec-li__body">
              <span className="ec-li__title" style={memberTitleStyle}>
                {member.username}
              </span>
              {meta && <span className="ec-li__meta">{meta}</span>}
            </span>
            {member.id === managerId && <ManagerBadge />}
          </>
        )
        return linkTo ? (
          <li key={member.id}>
            <Link className="ec-li" to={linkTo(member)}>
              {rowContent}
            </Link>
          </li>
        ) : (
          <li className="ec-li" key={member.id}>
            {rowContent}
          </li>
        )
      })}
    </ul>
  )
}
