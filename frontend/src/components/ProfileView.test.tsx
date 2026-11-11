import { screen, waitFor, within } from '@testing-library/react'
import type { Metric, Team, UserProfile } from '@/api/types'
import { ProfileView } from '@/components/ProfileView'
import { mockFetch, type FetchRoutes } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'

const metrics: Metric = {
  attempts: 9,
  accepted: 3,
  wrongAnswer: 4,
  timeLimit: 2,
  memoryLimit: 0,
  runtimeError: 0,
  compilationError: 0,
  idlenessLimitExceeded: 0,
  securityViolation: 0,
}

const zeroMetrics: Metric = { ...metrics, attempts: 0, accepted: 0, wrongAnswer: 0, timeLimit: 0 }

const profile: UserProfile = {
  id: 5,
  username: 'marinaalves',
  creationDate: '2026-02-02T12:00:00Z',
  teamId: 7,
  isBannedFromVideos: true,
  metrics,
  solved: [
    { id: 1, title: 'Labirinto do Calouro' },
    { id: 4, title: 'Ilhas no mapa' },
  ],
  tried: [{ id: 2, title: 'Fila do bandejão', lastVerdict: 'WrongAnswer' }],
}

const team: Team = { id: 7, name: 'Segfault Sem Fim', creationDate: '2026-01-01T12:00:00Z', creatorId: 5, managerId: 5, members: [] }

const baseRoutes: FetchRoutes = {
  'GET /api/teams/7': { status: 200, body: team },
  'GET /api/questions': { status: 200, body: [] },
}

type RenderOptions = Partial<{ profile: UserProfile; showHandle: boolean; showUploadBan: boolean }>

function renderView(options: RenderOptions = {}) {
  return renderWithProviders(
    <ProfileView
      profile={options.profile ?? profile}
      displayName="Marina Alves"
      showHandle={options.showHandle ?? true}
      showUploadBan={options.showUploadBan ?? true}
    />,
  )
}

const kpiValues = () =>
  Array.from(document.querySelectorAll('.ec-kpi')).map((kpi) => [
    kpi.querySelector('.ec-kpi__l')?.textContent,
    kpi.querySelector('.ec-kpi__v')?.textContent,
  ])

test('header shows the name, initials, handle, creation date and badges', async () => {
  mockFetch(baseRoutes)
  renderView()
  const heading = screen.getByRole('heading', { level: 1 })
  expect(heading).toHaveTextContent('Marina Alves')
  expect(heading).toHaveClass('ec-h1', 'app-profile-name')
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  const avatar = screen.getByText('MA')
  expect(avatar).toHaveClass('ec-avatar', 'ec-avatar--lg')
  expect(avatar).toHaveAttribute('aria-hidden', 'true')
  expect(screen.getByText('@marinaalves')).toHaveClass('ec-mono')
  expect(screen.getByText('conta criada em 02/02/2026')).toHaveClass('ec-mono', 'ec-subtle')

  const teamBadge = await screen.findByRole('link', { name: 'Time: Segfault Sem Fim' })
  expect(teamBadge).toHaveAttribute('href', '/times/7')
  expect(screen.getByText('Proibido de enviar vídeos')).toHaveClass('ec-badge', 'ec-b-danger')
})

test('handle and ban badge are hidden when not requested', async () => {
  mockFetch(baseRoutes)
  renderView({ showHandle: false, showUploadBan: false })
  await screen.findByRole('link', { name: 'Time: Segfault Sem Fim' })
  expect(screen.queryByText('@marinaalves')).not.toBeInTheDocument()
  expect(screen.queryByText('Proibido de enviar vídeos')).not.toBeInTheDocument()
})

test('ban badge needs an actual ban', async () => {
  const { calls } = mockFetch(baseRoutes)
  renderView({ profile: { ...profile, isBannedFromVideos: false } })
  await screen.findByRole('link', { name: 'Time: Segfault Sem Fim' })
  expect(screen.queryByText('Proibido de enviar vídeos')).not.toBeInTheDocument()
  expect(calls('GET /api/teams/7')).toHaveLength(1)
})

test('no team badge without a team', async () => {
  const { fetchMock, calls } = mockFetch(baseRoutes)
  const { queryClient } = renderView({ profile: { ...profile, teamId: null } })
  await waitFor(() => expect(queryClient.getQueryState(['questions'])?.status).toBe('success'))
  expect(screen.queryByText(/^Time:/)).not.toBeInTheDocument()
  expect(calls('GET /api/teams/7')).toHaveLength(0)
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(screen.getByText('Proibido de enviar vídeos')).toBeInTheDocument()
})

test('a team 404 omits the team badge', async () => {
  const { calls } = mockFetch({ ...baseRoutes, 'GET /api/teams/7': { status: 404, body: { title: 'Não encontrado' } } })
  const { queryClient } = renderView()
  await waitFor(() => expect(queryClient.getQueryState(['teams', 7])?.status).toBe('error'))
  expect(calls('GET /api/teams/7')).toHaveLength(1)
  expect(screen.queryByText(/^Time:/)).not.toBeInTheDocument()
  expect(screen.getByText('Proibido de enviar vídeos')).toBeInTheDocument()
})

test('KPIs show attempts, solved and only-tried counts next to the chart and lists', async () => {
  mockFetch(baseRoutes)
  renderView()
  expect(kpiValues()).toEqual([
    ['Tentativas', '9'],
    ['Resolvidas', '2'],
    ['Só tentadas', '1'],
  ])
  const grid = document.querySelector('.ec-grid-main')!
  expect(grid).toHaveClass('app-profile-grid')
  expect(within(grid as HTMLElement).getByText('Tentativas por veredicto')).toHaveClass('ec-h3')
  expect(within(grid as HTMLElement).getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
    'Questões resolvidas',
    'Questões tentadas',
  ])
  await screen.findByRole('link', { name: 'Time: Segfault Sem Fim' })
})

test('the chart lists the 8 verdicts with zero attempts', async () => {
  mockFetch(baseRoutes)
  renderView({ profile: { ...profile, metrics: zeroMetrics, solved: [], tried: [] } })
  const chart = document.querySelector<HTMLElement>('.ec-chart')!
  expect(within(chart).getAllByRole('listitem')).toHaveLength(8)
  expect(within(chart).getByRole('listitem', { name: 'AC, 0 tentativas, 0%' })).toBeInTheDocument()
  expect(kpiValues()).toEqual([
    ['Tentativas', '0'],
    ['Resolvidas', '0'],
    ['Só tentadas', '0'],
  ])
  await screen.findByRole('link', { name: 'Time: Segfault Sem Fim' })
})
