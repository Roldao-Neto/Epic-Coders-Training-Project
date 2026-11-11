import { render, screen, within } from '@testing-library/react'
import { MemberSlots } from '@/components/MemberSlots'

const members = [
  { id: 1, username: 'rafasouza' },
  { id: 2, username: 'marinaalves' },
]

test('lists the manager first with initials and the manager badge', () => {
  render(<MemberSlots members={members} managerId={2} />)
  const [first, second] = screen.getAllByRole('listitem')
  expect(first).toHaveClass('ec-slot')
  expect(within(first).getByText('MA')).toHaveClass('ec-avatar', 'ec-avatar--sm')
  expect(first).toHaveTextContent('marinaalves')
  expect(within(first).getByText('Gerente')).toHaveClass('ec-badge')
  expect(second).toHaveTextContent('rafasouza')
  expect(within(second).queryByText('Gerente')).not.toBeInTheDocument()
})

test('fills the remaining capacity with free slots', () => {
  render(<MemberSlots members={members} managerId={2} capacity={3} />)
  const freeSlot = screen.getByText('Vaga livre').closest('li')
  expect(freeSlot).toHaveClass('ec-slot', 'ec-slot--free')
  expect(screen.getAllByRole('listitem')).toHaveLength(3)
})

test('shows no free slot when full and only the first n with a limit', () => {
  render(<MemberSlots members={members} managerId={2} capacity={2} limit={1} />)
  expect(screen.queryByText('Vaga livre')).not.toBeInTheDocument()
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
  expect(screen.getByText('marinaalves')).toBeInTheDocument()
})
