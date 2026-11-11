import { fireEvent, screen, within } from '@testing-library/react'
import type { Me, Metric, Question, Team, UserProfile } from '@/api/types'
import { ptBR } from '@/i18n/pt-BR'
import { MyProfilePage } from '@/pages/MyProfilePage'
import { mockFetch, type FetchRoutes } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'

const labels = ptBR.profile
const marina: Me = { id: 5, username: 'marinaalves', email: 'marina@example.com', role: 'user', githubName: 'Marina Alves' }

const metrics: Metric = {
  attempts: 6,
  accepted: 2,
  wrongAnswer: 3,
  timeLimit: 1,
  memoryLimit: 0,
  runtimeError: 0,
  compilationError: 0,
  idlenessLimitExceeded: 0,
  securityViolation: 0,
}

const profile: UserProfile = {
  id: 5,
  username: 'marinaalves',
  creationDate: '2026-02-02T12:00:00Z',
  teamId: 7,
  isBannedFromVideos: true,
  metrics,
  solved: [{ id: 1, title: 'Labirinto do Calouro' }],
  tried: [{ id: 2, title: 'Fila do bandejão', lastVerdict: 'WrongAnswer' }],
}

const team: Team = { id: 7, name: 'Segfault Sem Fim', creationDate: '2026-01-01T12:00:00Z', creatorId: 5, managerId: 5, members: [] }

const question = (id: number, title: string): Question => ({
  id,
  title,
  isExternal: false,
  questionPath: `/problemas/${id}.pdf`,
  solutionPath: null,
  authorId: 5,
  authorUsername: 'marinaalves',
  videoSolutionId: null,
  likes: 0,
  dislikes: 0,
})

const routes = (session: Me = marina, overrides: FetchRoutes = {}): FetchRoutes => ({
  'GET /api/auth/me': { status: 200, body: session },
  'GET /api/users/me': { status: 200, body: profile },
  'GET /api/teams/7': { status: 200, body: team },
  'GET /api/questions': { status: 200, body: [question(1, 'Labirinto do Calouro'), question(2, 'Fila do bandejão')] },
  ...overrides,
})

test('shows the GitHub name with the handle, badges and lists', async () => {
  const { calls } = mockFetch(routes())
  renderWithProviders(<MyProfilePage />)
  expect(await screen.findByRole('heading', { level: 1, name: 'Marina Alves' })).toBeInTheDocument()
  expect(screen.getByText('@marinaalves')).toBeInTheDocument()
  expect(screen.getByText('Proibido de enviar vídeos')).toBeInTheDocument()
  expect(await screen.findByRole('link', { name: 'Time: Segfault Sem Fim' })).toHaveAttribute('href', '/times/7')

  const desktop = document.querySelector<HTMLElement>('.ec-hide-m')!
  expect(within(desktop).getByRole('link', { name: /Labirinto do Calouro/ })).toHaveAttribute('href', '/questoes/1')
  expect(within(desktop).getByRole('link', { name: /Fila do bandejão/ })).toHaveAttribute('href', '/questoes/2')
  expect(calls('GET /api/users/me')).toHaveLength(1)
})

test('falls back to the username when there is no GitHub name', async () => {
  mockFetch(routes({ ...marina, githubName: null }))
  renderWithProviders(<MyProfilePage />)
  expect(await screen.findByRole('heading', { level: 1, name: 'marinaalves' })).toBeInTheDocument()
  expect(screen.getByText('@marinaalves')).toBeInTheDocument()
  await screen.findByRole('link', { name: 'Time: Segfault Sem Fim' })
})

test('an error offers a retry that loads the profile', async () => {
  const { calls } = mockFetch(
    routes(marina, {
      'GET /api/users/me': [
        { status: 500, body: { title: 'Erro', detail: 'Falha ao ler o perfil.' } },
        { status: 200, body: profile },
      ],
    }),
  )
  renderWithProviders(<MyProfilePage />)
  expect(await screen.findByRole('heading', { name: labels.loadError })).toBeInTheDocument()
  expect(screen.getByText('Falha ao ler o perfil.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: ptBR.states.error.retry }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Marina Alves' })).toBeInTheDocument()
  expect(calls('GET /api/users/me')).toHaveLength(2)
  await screen.findByRole('link', { name: 'Time: Segfault Sem Fim' })
})
