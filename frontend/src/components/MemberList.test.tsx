import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { MemberList } from '@/components/MemberList'

const members = [
  { id: 1, username: 'rafasouza' },
  { id: 2, username: 'marinaalves' },
]

test('lists the manager first with avatar, title and badge', () => {
  render(<MemberList members={members} managerId={2} />)
  const [first, second] = screen.getAllByRole('listitem')
  expect(first).toHaveClass('ec-li')
  expect(within(first).getByText('MA')).toHaveClass('ec-avatar')
  expect(within(first).getByText('marinaalves')).toHaveClass('ec-li__title')
  expect(within(first).getByText('Gerente')).toBeInTheDocument()
  expect(within(second).queryByText('Gerente')).not.toBeInTheDocument()
  expect(document.querySelector('.ec-li__meta')).toBeNull()
})

test('shows the meta only when provided for a member', () => {
  render(
    <MemberList
      members={members}
      managerId={2}
      metaOf={(member) => (member.id === 1 ? '44 resolvidas' : undefined)}
    />,
  )
  expect(screen.getByText('44 resolvidas')).toHaveClass('ec-li__meta')
  expect(document.querySelectorAll('.ec-li__meta')).toHaveLength(1)
})

test('rows are static without linkTo', () => {
  render(<MemberList members={members} managerId={2} />)
  expect(screen.queryByRole('link')).toBeNull()
})

test('with linkTo each whole row is a link named by its content', () => {
  render(
    <MemoryRouter>
      <MemberList members={members} managerId={2} linkTo={(member) => `/perfil/${member.id}`} />
    </MemoryRouter>,
  )
  const [first, second] = screen.getAllByRole('listitem')
  expect(first).not.toHaveClass('ec-li')
  const managerLink = within(first).getByRole('link', { name: /marinaalves/ })
  expect(managerLink).toHaveClass('ec-li')
  expect(managerLink).toHaveAttribute('href', '/perfil/2')
  expect(managerLink).not.toHaveAttribute('aria-label')
  expect(within(managerLink).getByText('Gerente')).toBeInTheDocument()
  expect(within(second).getByRole('link', { name: /rafasouza/ })).toHaveAttribute('href', '/perfil/1')
})
