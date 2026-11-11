import { render } from '@testing-library/react'
import type { Metric } from '@/api/types'
import { MetricKpis } from '@/components/MetricKpis'

const metricWith = (attempts: number, accepted: number): Metric => ({
  attempts,
  accepted,
  wrongAnswer: attempts - accepted,
  timeLimit: 0,
  memoryLimit: 0,
  runtimeError: 0,
  compilationError: 0,
  idlenessLimitExceeded: 0,
  securityViolation: 0,
})

const kpiTexts = (container: HTMLElement) =>
  [...container.querySelectorAll('.ec-card.ec-kpi')].map((kpi) => [
    kpi.querySelector('.ec-kpi__l')?.textContent,
    kpi.querySelector('.ec-kpi__v')?.textContent,
  ])

test('shows attempts, accepted and the rounded acceptance rate', () => {
  const { container } = render(<MetricKpis metric={metricWith(385, 128)} />)
  expect(kpiTexts(container)).toEqual([
    ['Tentativas', '385'],
    ['Aceitas (AC)', '128'],
    ['Taxa de AC', '33%'],
  ])
})

test('shows a dash as the rate when there are no attempts', () => {
  const { container } = render(<MetricKpis metric={metricWith(0, 0)} />)
  expect(kpiTexts(container)[2]).toEqual(['Taxa de AC', '—'])
})
