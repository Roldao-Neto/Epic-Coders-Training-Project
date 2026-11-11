import { isMember, orderedMembers } from '@/components/members'

const members = [
  { id: 1, username: 'rafasouza' },
  { id: 2, username: 'marinaalves' },
  { id: 3, username: 'liviat' },
]

test('puts the manager first and keeps the others in order', () => {
  expect(orderedMembers(members, 2).map((member) => member.id)).toEqual([2, 1, 3])
})

test('tells whether a user is a member', () => {
  expect(isMember(members, 3)).toBe(true)
  expect(isMember(members, 9)).toBe(false)
})
