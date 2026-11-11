import { screen } from '@testing-library/react'
import { useLocation } from 'react-router'
import { AppRoutes } from '@/App'
import { ptBR } from '@/i18n/pt-BR'
import { mockFetch } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'

const user = { id: 1, username: 'marinaalves', email: 'marina@example.com', role: 'user', githubName: 'Marina Alves' }
const admin = { id: 2, username: 'cmenezes', email: 'carlos@example.com', role: 'admin', githubName: null }
const noRoadmaps = { 'GET /api/roadmaps': { status: 200, body: [] } }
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
  mockFetch({ ...anonymous, ...noRoadmaps })
  renderApp('/trilhas')
  expect(await screen.findByRole('heading', { level: 1, name: ptBR.nav.roadmaps })).toBeInTheDocument()
  expect(screen.getAllByRole('navigation', { name: ptBR.nav.label })).toHaveLength(2)
})

test('an anonymous visitor opens a roadmap detail', async () => {
  mockFetch({
    ...anonymous,
    'GET /api/roadmaps/4': {
      status: 200,
      body: { id: 4, title: 'Fundamentos', isOpenAccess: true, position: 0, parentId: null, children: [], videos: [] },
    },
  })
  renderApp('/trilhas/4')
  expect(await screen.findByRole('heading', { level: 1, name: 'Fundamentos' })).toBeInTheDocument()
})

test('/trilhas/enviar opens the upload page, not a roadmap detail', async () => {
  mockFetch({ ...sessionOf(admin), ...noRoadmaps })
  renderApp('/trilhas/enviar')
  expect(await screen.findByRole('heading', { level: 1, name: ptBR.videoUpload.title })).toBeInTheDocument()
})

test('/questoes/nova opens the question form, not a question detail', async () => {
  mockFetch({ ...sessionOf(admin), 'GET /api/videos': { status: 200, body: [] } })
  renderApp('/questoes/nova')
  expect(await screen.findByRole('heading', { level: 1, name: ptBR.questionForm.newTitle })).toBeInTheDocument()
})

test('an anonymous visitor on the upload page lands on login keeping the roadmap', async () => {
  mockFetch(anonymous)
  renderApp('/trilhas/enviar?trilha=3')
  expect(await screen.findByRole('heading', { level: 1, name: ptBR.login.title })).toBeInTheDocument()
  expect(screen.getByTestId('location')).toHaveTextContent(
    `/?returnUrl=${encodeURIComponent('/trilhas/enviar?trilha=3')}`,
  )
})

test('/videos/:id/editar opens the video edit page', async () => {
  mockFetch({
    ...sessionOf(admin),
    'GET /api/videos/5': {
      status: 200,
      body: {
        id: 5,
        url: 'https://youtu.be/dQw4w9WgXcQ',
        title: 'BFS',
        durationSeconds: 60,
        likes: 0,
        dislikes: 0,
        authorId: 1,
        authorUsername: 'marinaalves',
        roadmapId: null,
        position: 0,
        status: 'Approved',
        rejectionReason: null,
      },
    },
  })
  renderApp('/videos/5/editar')
  expect(await screen.findByRole('heading', { level: 1, name: ptBR.videoEdit.title })).toBeInTheDocument()
})

test('a user on /perfil sees the profile', async () => {
  mockFetch({
    ...sessionOf(user),
    'GET /api/users/me': {
      status: 200,
      body: {
        id: 1,
        username: 'marinaalves',
        creationDate: '2026-02-02T12:00:00Z',
        teamId: null,
        isBannedFromVideos: false,
        metrics: {
          attempts: 0,
          accepted: 0,
          wrongAnswer: 0,
          timeLimit: 0,
          memoryLimit: 0,
          runtimeError: 0,
          compilationError: 0,
          idlenessLimitExceeded: 0,
          securityViolation: 0,
        },
        solved: [],
        tried: [],
      },
    },
    'GET /api/questions': { status: 200, body: [] },
  })
  renderApp('/perfil')
  expect(await screen.findByRole('heading', { level: 1, name: 'Marina Alves' })).toBeInTheDocument()
  expect(await screen.findAllByText(ptBR.profile.noSolved)).not.toHaveLength(0)
})

test('an admin on the student profile sees the forbidden state without loading a profile', async () => {
  const { calls } = mockFetch(sessionOf(admin))
  renderApp('/perfil')
  expect(await screen.findByRole('heading', { level: 1, name: ptBR.states.forbidden.title })).toBeInTheDocument()
  expect(screen.getByText(ptBR.states.forbidden.code)).toBeInTheDocument()
  expect(calls('GET /api/users/me')).toHaveLength(0)
})

test('a user on moderation sees the forbidden state', async () => {
  mockFetch(sessionOf(user))
  renderApp('/moderacao')
  expect(await screen.findByRole('heading', { level: 1, name: ptBR.states.forbidden.title })).toBeInTheDocument()
})

test('an admin sees moderation', async () => {
  mockFetch({
    ...sessionOf(admin),
    ...noRoadmaps,
    'GET /api/videos/pending': { status: 200, body: [] },
    'GET /api/users/video-bans': { status: 200, body: [] },
  })
  renderApp('/moderacao')
  expect(await screen.findByRole('heading', { level: 1, name: ptBR.nav.moderation })).toBeInTheDocument()
})

test('an unknown path shows the not found state', async () => {
  mockFetch(sessionOf(user))
  renderApp('/nao-existe')
  expect(await screen.findByRole('heading', { level: 1, name: ptBR.states.notFound.title })).toBeInTheDocument()
})

test('a signed-in user on the login page is redirected to the roadmaps', async () => {
  mockFetch({ ...sessionOf(user), ...noRoadmaps })
  renderApp('/')
  expect(await screen.findByRole('heading', { level: 1, name: ptBR.nav.roadmaps })).toBeInTheDocument()
  expect(screen.getByTestId('location')).toHaveTextContent('/trilhas')
})
