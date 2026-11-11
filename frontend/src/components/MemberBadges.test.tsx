import { render, screen } from '@testing-library/react'
import { ManagerBadge, MemberBadge } from '@/components/MemberBadges'

test.each([
  [<ManagerBadge key="manager" />, 'Gerente', 'ec-b-brand'],
  [<MemberBadge key="team" kind="team" />, 'Seu time', 'ec-b-success'],
  [<MemberBadge key="group" kind="group" />, 'Seu grupo', 'ec-b-success'],
])('renders a badge with icon and text', (badge, text, colorClass) => {
  render(badge)
  const element = screen.getByText(text)
  expect(element).toHaveClass('ec-badge', colorClass)
  expect(element.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
})
