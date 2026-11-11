import { fireEvent, screen } from '@testing-library/react'
import { ApiError } from '@/api/http'
import { ApiErrorState } from '@/components/ApiErrorState'
import { ptBR } from '@/i18n/pt-BR'
import { renderWithProviders } from '@/test/renderWithProviders'

test('401 shows the session expired state with a login link back to the page', () => {
  renderWithProviders(<ApiErrorState error={new ApiError(401, 'Unauthorized', null)} />, {
    initialEntries: ['/times?aba=membros'],
  })
  expect(screen.getByRole('heading', { name: ptBR.states.sessionExpired.title })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: ptBR.states.sessionExpired.action })).toHaveAttribute(
    'href',
    `/api/auth/login?returnUrl=${encodeURIComponent('/times?aba=membros')}`,
  )
})

test('403 shows the forbidden state', () => {
  renderWithProviders(<ApiErrorState error={new ApiError(403, 'Forbidden', null)} />)
  expect(screen.getByRole('heading', { name: ptBR.states.forbidden.title })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: ptBR.states.forbidden.action })).toHaveAttribute('href', '/trilhas')
})

test('404 shows the not found state', () => {
  renderWithProviders(<ApiErrorState error={new ApiError(404, 'Not Found', null)} />)
  expect(screen.getByRole('heading', { name: ptBR.states.notFound.title })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: ptBR.states.notFound.action })).toHaveAttribute('href', '/trilhas')
})

test('other API errors show the status, the problem detail and a retry button', () => {
  const onRetry = vi.fn()
  const { container } = renderWithProviders(
    <ApiErrorState error={new ApiError(500, 'Internal Server Error', 'Tempo de conexão esgotado.')} onRetry={onRetry} />,
  )
  expect(container.querySelector('section')).toHaveClass('ec-b-danger')
  expect(container.querySelector('.ec-eyebrow')).toHaveTextContent(`${ptBR.states.error.code} 500`)
  expect(screen.getByRole('heading', { name: ptBR.states.error.title })).toBeInTheDocument()
  expect(container.querySelector('.ec-apierr')).toHaveTextContent('Tempo de conexão esgotado.')
  fireEvent.click(screen.getByRole('button', { name: ptBR.states.error.retry }))
  expect(onRetry).toHaveBeenCalledOnce()
})

test('a non-API error shows the generic error without detail', () => {
  const { container } = renderWithProviders(<ApiErrorState error={new TypeError('Failed to fetch')} />)
  expect(container.querySelector('.ec-eyebrow')).toHaveTextContent(ptBR.states.error.code)
  expect(container.querySelector('.ec-apierr')).toBeNull()
  expect(screen.queryByRole('button')).toBeNull()
})

test('a custom title replaces the generic error title', () => {
  renderWithProviders(<ApiErrorState error={new ApiError(500, 'Internal Server Error', null)} title="Sem questões" />)
  expect(screen.getByRole('heading', { name: 'Sem questões' })).toBeInTheDocument()
})

test.each([401, 403, 404, 500])('%i forwards the heading level', (status) => {
  renderWithProviders(<ApiErrorState error={new ApiError(status, 'Error', null)} headingLevel={1} />)
  expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
})
