import { render } from '@testing-library/react'
import { KpiGrid } from '@/components/KpiGrid'

test('renders each KPI as a card with its value and label, in order', () => {
  const { container } = render(
    <KpiGrid
      kpis={[
        { label: 'Tentativas', value: '177' },
        { label: 'Resolvidas', value: '61' },
        { label: 'Só tentadas', value: '23' },
      ]}
    />,
  )
  const kpis = [...container.querySelectorAll('.ec-grid > .ec-card.ec-kpi')].map((kpi) => [
    kpi.querySelector('.ec-kpi__l')?.textContent,
    kpi.querySelector('.ec-kpi__v')?.textContent,
  ])
  expect(kpis).toEqual([
    ['Tentativas', '177'],
    ['Resolvidas', '61'],
    ['Só tentadas', '23'],
  ])
})
