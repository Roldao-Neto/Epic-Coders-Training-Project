import { screen } from '@testing-library/react'
import { useLocation } from 'react-router'
import { AppRoutes } from '@/App'
import { ptBR } from '@/i18n/pt-BR'
import { mockFetch } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'

const user = { id: 1, username: 'marinaalves', email: 'marina@example.com', role: 'user', githubName: 'Marina Alves' }
const admin = { id: 2, username: 'cmenezes', email: 'carlos@example.com', role: 'admin', githubName: null }
const sessionOf = (body: unknown) => ({ 'GET /api/auth/me': { status: 200, body } })
const anonymous = { 'GET /api/auth/me': { status: 401, body: { title: 'Unauthorized' } } }

function CurrentLocation() {
  const location = useLocation()
  return <p data-testid="location">{location.pathname + location.search}</p>
}

function renderApp(entry: string) {
  return renderWithProviders(
    <>
      <AppRoutes />
      <CurrentLocation />
    </>,
    { initialEntries: [entry] },
  )
}

test('an anonymous visitor on a protected route lands on login with the returnUrl', async () => {
  mockFetch(anonymous)
  renderApp('/times?page=2')
  expect(await screen.findByRole('heading', { level: 1, name: ptBR.login.title })).toBeInTheDocument()
  expect(screen.getByTestId('location')).toHaveTextContent(`/?returnUrl=${encodeURIComponent('/times?page=2')}`)
})

test('an anonymous visitor sees the open roadmaps inside the shell', async () => {
  mockFetch(anonymous)
  renderApp('/trilhas')
  expect(await screen.findByRole('heading', { level: 1, name: ptBR.nav.roadmaps })).toBeInTheDocument()
  expect(screen.getAllByRole('navigation', { name: ptBR.nav.label })).toHaveLength(2)
})

test('a user sees a protected page', async () => {
  mockFetch(sessionOf(user))
  renderApp('/perfil')
  expect(await screen.findByRole('heading', { level: 1, name: ptBR.nav.profile })).toBeInTheDocument()
})

test('an admin on the student profile sees the forbidden state', async () => {
  mockFetch(sessionOf(admin))
  renderApp('/perfil')
  expect(await screen.findByRole('heading', { name: ptBR.states.forbidden.title })).toBeInTheDocument()
  expect(screen.getByText(ptBR.states.forbidden.code)).toBeInTheDocument()
})

test('a user on moderation sees the forbidden state', async () => {
  mockFetch(sessionOf(user))
  renderApp('/moderacao')
  expect(await screen.findByRole('heading', { name: ptBR.states.forbidden.title })).toBeInTheDocument()
})

test('an admin sees moderation', async () => {
  mockFetch(sessionOf(admin))
  renderApp('/moderacao')
  expect(await screen.findByRole('heading', { level: 1, name: ptBR.nav.moderation })).toBeInTheDocument()
})

test('an unknown path shows the not found state', async () => {
  mockFetch(sessionOf(user))
  renderApp('/nao-existe')
  expect(await screen.findByRole('heading', { name: ptBR.states.notFound.title })).toBeInTheDocument()
})

test('a signed-in user on the login page is redirected to the roadmaps', async () => {
  mockFetch(sessionOf(user))
  renderApp('/')
  expect(await screen.findByRole('heading', { level: 1, name: ptBR.nav.roadmaps })).toBeInTheDocument()
  expect(screen.getByTestId('location')).toHaveTextContent('/trilhas')
})
