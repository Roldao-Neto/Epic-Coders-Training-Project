import { render, screen } from '@testing-library/react'
import { Verdict } from '@/components/Verdict'
import { verdicts } from '@/components/verdicts'

test('lists the 8 verdicts in the design order', () => {
  expect(verdicts.map((info) => info.abbreviation)).toEqual([
    'AC', 'WA', 'TLE', 'MLE', 'RE', 'CE', 'ILE', 'SV',
  ])
})

test('shows icon, abbreviation and the official name for screen readers', () => {
  const { container } = render(<Verdict verdict="WrongAnswer" />)
  const badge = container.querySelector('span.ec-verdict')
  expect(badge).toHaveClass('ec-v-wa')
  expect(badge).toHaveAttribute('title', 'Wrong Answer')
  expect(badge?.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  expect(badge).toHaveTextContent('WA — Wrong Answer')
  expect(screen.getByText('— Wrong Answer', { exact: false })).toHaveClass('ec-sr')
})
