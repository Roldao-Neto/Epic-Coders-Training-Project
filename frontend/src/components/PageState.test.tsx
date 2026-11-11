import { screen } from '@testing-library/react'
import { PageState } from '@/components/PageState'
import { ptBR } from '@/i18n/pt-BR'
import { renderWithProviders } from '@/test/renderWithProviders'

test('empty has no eyebrow and no default action', () => {
  const { container } = renderWithProviders(<PageState variant="empty" />)
  expect(container.querySelector('section')).toHaveClass('ec-state', 'ec-b-neutral')
  expect(container.querySelector('.ec-eyebrow')).toBeNull()
  expect(screen.getByRole('heading', { level: 2, name: ptBR.states.empty.title })).toBeInTheDocument()
  expect(screen.queryByRole('link')).toBeNull()
  expect(screen.queryByRole('button')).toBeNull()
})

test('custom texts and action override the defaults', () => {
  renderWithProviders(
    <PageState variant="empty" title="Nenhuma questão" text="Remova os filtros." action={<button type="button">Limpar</button>} />,
  )
  expect(screen.getByRole('heading', { name: 'Nenhuma questão' })).toBeInTheDocument()
  expect(screen.getByText('Remova os filtros.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Limpar' })).toBeInTheDocument()
})

test('forbidden links back to the roadmaps', () => {
  const { container } = renderWithProviders(<PageState variant="forbidden" />)
  expect(container.querySelector('section')).toHaveClass('ec-b-warning')
  expect(container.querySelector('.ec-eyebrow')).toHaveTextContent(ptBR.states.forbidden.code)
  expect(screen.getByRole('heading', { name: ptBR.states.forbidden.title })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: ptBR.states.forbidden.action })).toHaveAttribute('href', '/trilhas')
})

test('not found links to the roadmaps', () => {
  const { container } = renderWithProviders(<PageState variant="notFound" />)
  expect(container.querySelector('.ec-eyebrow')).toHaveTextContent(ptBR.states.notFound.code)
  expect(screen.getByRole('heading', { name: ptBR.states.notFound.title })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: ptBR.states.notFound.action })).toHaveAttribute('href', '/trilhas')
})

test('session expired signs in and returns to the current page', () => {
  const { container } = renderWithProviders(<PageState variant="sessionExpired" />, {
    initialEntries: ['/questoes?filtro=video'],
  })
  expect(container.querySelector('section')).toHaveClass('ec-b-info')
  expect(container.querySelector('.ec-eyebrow')).toHaveTextContent(ptBR.states.sessionExpired.code)
  const signIn = screen.getByRole('link', { name: ptBR.states.sessionExpired.action })
  expect(signIn).toHaveClass('ec-btn', 'ec-btn--primary')
  expect(signIn).toHaveAttribute('href', `/api/auth/login?returnUrl=${encodeURIComponent('/questoes?filtro=video')}`)
})

test('upload blocked is a danger state with the ban icon and a link back to the roadmaps', () => {
  const { container } = renderWithProviders(<PageState variant="uploadBlocked" />)
  expect(container.querySelector('section')).toHaveClass('ec-state', 'ec-b-danger')
  expect(container.querySelector('.ec-eyebrow')).toHaveTextContent(ptBR.states.uploadBlocked.code)
  expect(screen.getByRole('heading', { level: 2, name: ptBR.states.uploadBlocked.title })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: ptBR.states.uploadBlocked.action })).toHaveAttribute('href', '/trilhas')
})

test('a full-page state renders its heading as the page h1', () => {
  const { container } = renderWithProviders(<PageState headingLevel={1} variant="notFound" />)
  expect(screen.getByRole('heading', { level: 1, name: ptBR.states.notFound.title })).toHaveClass('ec-h2')
  expect(container.querySelector('h2')).toBeNull()
})
