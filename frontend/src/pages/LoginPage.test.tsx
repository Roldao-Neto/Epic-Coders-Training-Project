import { screen } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import { ptBR } from '@/i18n/pt-BR'
import { LoginPage } from '@/pages/LoginPage'
import { mockFetch } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'

const user = { id: 1, username: 'ana', email: 'ana@example.com', role: 'user', githubName: 'Ana Souza' }
const anonymous = { 'GET /api/auth/me': { status: 401, body: { title: 'Unauthorized' } } }

function renderLogin(entry: string) {
  return renderWithProviders(
    <Routes>
      <Route path="/" element={<LoginPage />} />
      <Route path="*" element={<LandingPath />} />
    </Routes>,
    { initialEntries: [entry] },
  )
}

function LandingPath() {
  const location = useLocation()
  return <p data-testid="landed">{location.pathname + location.search}</p>
}

test('renders one h1 and the sign in button without returnUrl', () => {
  mockFetch(anonymous)
  renderLogin('/')
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(screen.getByRole('heading', { level: 1, name: ptBR.login.title })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: ptBR.login.signIn })).toHaveAttribute('href', '/api/auth/login')
})

test('sign in button carries a safe returnUrl', () => {
  mockFetch(anonymous)
  renderLogin(`/?returnUrl=${encodeURIComponent('/times?aba=membros')}`)
  expect(screen.getByRole('link', { name: ptBR.login.signIn })).toHaveAttribute(
    'href',
    `/api/auth/login?returnUrl=${encodeURIComponent('/times?aba=membros')}`,
  )
})

test('an unsafe returnUrl is ignored', () => {
  mockFetch(anonymous)
  renderLogin(`/?returnUrl=${encodeURIComponent('//evil.example')}`)
  expect(screen.getByRole('link', { name: ptBR.login.signIn })).toHaveAttribute('href', '/api/auth/login')
})

test.each([
  ['deactivated', ptBR.login.errors.deactivated],
  ['failed', ptBR.login.errors.failed],
  ['unexpected', ptBR.login.errors.failed],
])('loginError=%s shows its alert', (loginError, message) => {
  mockFetch(anonymous)
  renderLogin(`/?loginError=${loginError}`)
  expect(screen.getByRole('alert')).toHaveTextContent(message)
})

test('no alert without loginError', () => {
  mockFetch(anonymous)
  renderLogin('/')
  expect(screen.queryByRole('alert')).toBeNull()
})

test('the button is rendered while the session loads', () => {
  mockFetch({ 'GET /api/auth/me': { status: 200, body: user } })
  renderLogin('/')
  expect(screen.getByRole('link', { name: ptBR.login.signIn })).toBeInTheDocument()
})

test('visitor link goes to the open roadmaps', () => {
  mockFetch(anonymous)
  renderLogin('/')
  expect(screen.getByRole('link', { name: ptBR.login.openRoadmaps })).toHaveAttribute('href', '/trilhas')
})

test.each([
  ['/', '/trilhas'],
  [`/?returnUrl=${encodeURIComponent('/times?aba=membros')}`, '/times?aba=membros'],
  [`/?returnUrl=${encodeURIComponent('//evil.example')}`, '/trilhas'],
  [`/?returnUrl=${encodeURIComponent('/\t/evil.com/x')}`, '/trilhas'],
  [`/?returnUrl=${encodeURIComponent('/?loginError=failed')}`, '/trilhas'],
])('a signed-in user on %s is redirected to %s', async (entry, landing) => {
  mockFetch({ 'GET /api/auth/me': { status: 200, body: user } })
  renderLogin(entry)
  expect(await screen.findByTestId('landed')).toHaveTextContent(landing)
})
