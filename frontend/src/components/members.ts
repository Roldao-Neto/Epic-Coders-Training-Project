import type { Member } from '@/api/types'

export function orderedMembers(members: Member[], managerId: number): Member[] {
  const manager = members.filter((member) => member.id === managerId)
  const others = members.filter((member) => member.id !== managerId)
  return [...manager, ...others]
}

export function isMember(members: Member[], userId: number): boolean {
  return members.some((member) => member.id === userId)
}
