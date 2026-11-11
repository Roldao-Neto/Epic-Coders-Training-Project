import { render, screen, within } from '@testing-library/react'
import type { Metric } from '@/api/types'
import { VerdictChart } from '@/components/VerdictChart'

const metric: Metric = {
  attempts: 149,
  accepted: 41,
  wrongAnswer: 63,
  timeLimit: 22,
  memoryLimit: 4,
  runtimeError: 11,
  compilationError: 7,
  idlenessLimitExceeded: 1,
  securityViolation: 0,
}

const emptyMetric: Metric = {
  attempts: 0,
  accepted: 0,
  wrongAnswer: 0,
  timeLimit: 0,
  memoryLimit: 0,
  runtimeError: 0,
  compilationError: 0,
  idlenessLimitExceeded: 0,
  securityViolation: 0,
}

const widthOf = (element: Element | null) =>
  (element as HTMLElement | null)?.style.getPropertyValue('--w')

test('captions the figure with the title and total attempts', () => {
  render(<VerdictChart title="Métricas do time" metric={metric} />)
  const caption = screen.getByRole('figure').querySelector('figcaption')
  expect(caption).toHaveTextContent('Métricas do time149 tentativas')
})

test('renders every verdict row in order with accessible labels, zero rows included', () => {
  render(<VerdictChart title="Métricas do time" metric={metric} />)
  const rows = within(screen.getByRole('list')).getAllByRole('listitem')
  expect(rows.map((row) => row.getAttribute('aria-label'))).toEqual([
    'AC, 41 tentativas, 28%',
    'WA, 63 tentativas, 42%',
    'TLE, 22 tentativas, 15%',
    'MLE, 4 tentativas, 3%',
    'RE, 11 tentativas, 7%',
    'CE, 7 tentativas, 5%',
    'ILE, 1 tentativa, 1%',
    'SV, 0 tentativas, 0%',
  ])
  expect(rows[1]).toHaveClass('ec-chart__row', 'ec-v-wa')
  expect(rows[1].querySelector('.ec-chart__val')).toHaveTextContent('63 42%')
})

test('bars are relative to the largest count and the stacked bar to the attempts', () => {
  const { container } = render(<VerdictChart title="Métricas do time" metric={metric} />)
  const bars = container.querySelectorAll('.ec-chart__bar')
  expect(widthOf(bars[0])).toBe('65.1%')
  expect(widthOf(bars[1])).toBe('100.0%')
  expect(widthOf(bars[7])).toBe('0.0%')
  const stackbar = container.querySelector('.ec-stackbar')
  expect(stackbar).toHaveAttribute('aria-hidden', 'true')
  const segments = stackbar?.querySelectorAll('span') ?? []
  expect(segments).toHaveLength(7)
  expect(widthOf(segments[1])).toBe('42.3%')
})

test('zero attempts render zero rows without dividing by zero', () => {
  const { container } = render(<VerdictChart title="Métricas do time" metric={emptyMetric} />)
  const rows = screen.getAllByRole('listitem')
  expect(rows).toHaveLength(8)
  expect(rows[0]).toHaveAttribute('aria-label', 'AC, 0 tentativas, 0%')
  container.querySelectorAll('.ec-chart__bar').forEach((bar) => expect(widthOf(bar)).toBe('0.0%'))
  expect(container.querySelector('.ec-stackbar')?.children).toHaveLength(0)
  expect(container.textContent).not.toMatch(/NaN|Infinity/)
})
