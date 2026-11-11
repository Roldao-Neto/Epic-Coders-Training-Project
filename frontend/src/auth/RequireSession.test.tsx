import { fireEvent, screen } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import { RequireSession } from '@/auth/RequireSession'
import { ptBR } from '@/i18n/pt-BR'
import { mockFetch } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'

const user = { id: 1, username: 'marinaalves', email: 'marina@example.com', role: 'user', githubName: null }

function LoginLocation() {
  const location = useLocation()
  return <p data-testid="login">{location.pathname + location.search}</p>
}

function renderGuard(entry = '/times') {
  return renderWithProviders(
    <Routes>
      <Route path="/" element={<LoginLocation />} />
      <Route
        path="*"
        element={
          <RequireSession roles={['user']}>
            <p>protected</p>
          </RequireSession>
        }
      />
    </Routes>,
    { initialEntries: [entry] },
  )
}

test('shows the loading list while the session loads', async () => {
  mockFetch({ 'GET /api/auth/me': { status: 200, body: user } })
  const { container } = renderGuard()
  expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
  expect(await screen.findByText('protected')).toBeInTheDocument()
})

test('a session error shows the API error with a working retry', async () => {
  const { fetchMock } = mockFetch({ 'GET /api/auth/me': { status: 500, body: { title: 'Erro', detail: 'Banco fora do ar' } } })
  renderGuard()
  expect(await screen.findByText('Banco fora do ar')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: ptBR.states.error.retry }))
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
})

test('an anonymous visitor is redirected to login keeping path and search', async () => {
  mockFetch({ 'GET /api/auth/me': { status: 401, body: { title: 'Unauthorized' } } })
  renderGuard('/times?aba=membros')
  expect(await screen.findByTestId('login')).toHaveTextContent(`/?returnUrl=${encodeURIComponent('/times?aba=membros')}`)
})
