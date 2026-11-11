import { render, screen } from '@testing-library/react'
import { LoadingList } from '@/components/LoadingList'
import { ptBR } from '@/i18n/pt-BR'

test('marks the skeleton list busy and announces the label', () => {
  const { container } = render(<LoadingList label="Carregando trilhas…" />)
  const list = container.querySelector('.ec-list')
  expect(list).toHaveAttribute('aria-busy', 'true')
  expect(list?.querySelectorAll('.ec-li')).toHaveLength(3)
  expect(screen.getByRole('status')).toHaveTextContent('Carregando trilhas…')
})

test('falls back to the generic loading label', () => {
  render(<LoadingList />)
  expect(screen.getByRole('status')).toHaveTextContent(ptBR.states.loading)
})
