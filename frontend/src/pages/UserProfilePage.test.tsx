import { screen, waitFor, within } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import type { Me, Metric, Question, Team, UserProfile } from '@/api/types'
import { ptBR } from '@/i18n/pt-BR'
import { UserProfilePage } from '@/pages/UserProfilePage'
import { mockFetch, type FetchRoutes } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'

const labels = ptBR.profile
const viewer: Me = { id: 5, username: 'marinaalves', email: 'marina@example.com', role: 'user', githubName: 'Marina Alves' }
const admin: Me = { id: 2, username: 'cmenezes', email: 'carlos@example.com', role: 'admin', githubName: null }

const metrics: Metric = {
  attempts: 3,
  accepted: 1,
  wrongAnswer: 2,
  timeLimit: 0,
  memoryLimit: 0,
  runtimeError: 0,
  compilationError: 0,
  idlenessLimitExceeded: 0,
  securityViolation: 0,
}

const profile: UserProfile = {
  id: 9,
  username: 'joaopedro',
  creationDate: '2026-03-04T12:00:00Z',
  teamId: 7,
  isBannedFromVideos: true,
  metrics,
  solved: [{ id: 1, title: 'Labirinto do Calouro' }],
  tried: [{ id: 2, title: 'Fila do bandejão', lastVerdict: 'WrongAnswer' }],
}

const team: Team = { id: 7, name: 'Segfault Sem Fim', creationDate: '2026-01-01T12:00:00Z', creatorId: 9, managerId: 9, members: [] }

const question = (id: number, title: string): Question => ({
  id,
  title,
  isExternal: false,
  questionPath: `/problemas/${id}.pdf`,
  solutionPath: null,
  authorId: 9,
  authorUsername: 'joaopedro',
  videoSolutionId: null,
  likes: 0,
  dislikes: 0,
})

const routes = (session: Me = viewer, overrides: FetchRoutes = {}): FetchRoutes => ({
  'GET /api/auth/me': { status: 200, body: session },
  'GET /api/users/9': { status: 200, body: profile },
  'GET /api/teams/7': { status: 200, body: team },
  'GET /api/questions': { status: 200, body: [question(1, 'Labirinto do Calouro'), question(2, 'Fila do bandejão')] },
  ...overrides,
})

function CurrentLocation() {
  return <p data-testid="location">{useLocation().pathname}</p>
}

function renderProfile(entry: string) {
  return renderWithProviders(
    <>
      <Routes>
        <Route path="/perfil" element={<h1>{labels.title}</h1>} />
        <Route path="/perfil/:id" element={<UserProfilePage />} />
      </Routes>
      <CurrentLocation />
    </>,
    { initialEntries: [entry] },
  )
}

test('shows the username without a handle line or the ban badge to a user viewer', async () => {
  const { calls } = mockFetch(routes())
  renderProfile('/perfil/9')
  expect(await screen.findByRole('heading', { level: 1, name: 'joaopedro' })).toBeInTheDocument()
  expect(screen.queryByText('@joaopedro')).not.toBeInTheDocument()
  expect(screen.getByText(labels.createdOn('04/03/2026'))).toBeInTheDocument()
  expect(await screen.findByRole('link', { name: 'Time: Segfault Sem Fim' })).toHaveAttribute('href', '/times/7')
  expect(screen.queryByText(ptBR.badges.bannedFromVideos)).not.toBeInTheDocument()

  const desktop = document.querySelector<HTMLElement>('.ec-hide-m')!
  expect(within(desktop).getByRole('link', { name: /Labirinto do Calouro/ })).toHaveAttribute('href', '/questoes/1')
  expect(within(desktop).getByRole('link', { name: /Fila do bandejão/ })).toHaveAttribute('href', '/questoes/2')
  expect(calls('GET /api/users/9')).toHaveLength(1)
})

test('an admin viewer sees the ban badge without loading their own profile', async () => {
  const { calls } = mockFetch(routes(admin))
  renderProfile('/perfil/9')
  expect(await screen.findByRole('heading', { level: 1, name: 'joaopedro' })).toBeInTheDocument()
  expect(screen.getByText(ptBR.badges.bannedFromVideos)).toBeInTheDocument()
  await screen.findByRole('link', { name: 'Time: Segfault Sem Fim' })
  expect(calls('GET /api/users/me')).toHaveLength(0)
})

test('the own id redirects to /perfil without loading the profile', async () => {
  const { calls } = mockFetch(routes())
  renderProfile('/perfil/5')
  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/perfil$/))
  expect(screen.getByRole('heading', { level: 1, name: labels.title })).toBeInTheDocument()
  expect(calls('GET /api/users/5')).toHaveLength(0)
})

test('a 404 shows the not found state', async () => {
  const { calls } = mockFetch(routes(viewer, { 'GET /api/users/999': { status: 404, body: { title: 'Not Found' } } }))
  renderProfile('/perfil/999')
  expect(await screen.findByRole('heading', { level: 1, name: ptBR.states.notFound.title })).toBeInTheDocument()
  expect(calls('GET /api/users/999')).toHaveLength(1)
})

test('an invalid id shows the not found state without a request', async () => {
  const { calls } = mockFetch(routes())
  renderProfile('/perfil/abc')
  expect(await screen.findByRole('heading', { level: 1, name: ptBR.states.notFound.title })).toBeInTheDocument()
  expect(calls('GET /api/users/abc')).toHaveLength(0)
})
