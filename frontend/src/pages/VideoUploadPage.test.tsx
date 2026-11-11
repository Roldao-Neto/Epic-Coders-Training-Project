import { fireEvent, screen, waitFor } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import type { Me, Roadmap, UserProfile, Video } from '@/api/types'
import { ptBR } from '@/i18n/pt-BR'
import { VideoUploadPage } from '@/pages/VideoUploadPage'
import { mockFetch, sentJson, type FetchRoutes } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { findToast } from '@/test/toasts'

const labels = ptBR.videoUpload
const formLabels = ptBR.videoForm
const marina: Me = { id: 1, username: 'marinaalves', email: 'marina@example.com', role: 'user', githubName: null }
const admin: Me = { id: 50, username: 'prof', email: 'prof@example.com', role: 'admin', githubName: null }

const roadmap = (id: number, title: string, overrides: Partial<Roadmap> = {}): Roadmap => ({
  id,
  title,
  isOpenAccess: true,
  position: 0,
  parentId: null,
  children: [],
  videos: [],
  ...overrides,
})

const search = roadmap(7, 'Busca em largura e profundidade', { parentId: 3 })
const graphs = roadmap(3, 'Grafos', { children: [{ id: 7, title: search.title, isOpenAccess: true, position: 0 }] })

const profile = (isBannedFromVideos: boolean): UserProfile => ({
  id: 1,
  username: 'marinaalves',
  creationDate: '2026-01-01T00:00:00Z',
  teamId: null,
  isBannedFromVideos,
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
})

const createdVideo = (overrides: Partial<Video> = {}): Video => ({
  id: 42,
  url: 'https://youtu.be/dQw4w9WgXcQ',
  title: 'Bipartição de grafos com BFS',
  durationSeconds: 680,
  likes: 0,
  dislikes: 0,
  authorId: 1,
  authorUsername: 'marinaalves',
  roadmapId: 7,
  position: 0,
  status: 'Pending',
  rejectionReason: null,
  ...overrides,
})

const roadmapRoutes: FetchRoutes = {
  'GET /api/roadmaps': { status: 200, body: [graphs] },
  'GET /api/roadmaps/7': { status: 200, body: search },
}

function Location() {
  const location = useLocation()
  return <p data-testid="location">{location.pathname}</p>
}

function renderUpload(session: Me, path: string, routes: FetchRoutes = {}, banned = false) {
  const profileRoute: FetchRoutes =
    session.role === 'user' ? { 'GET /api/users/me': { status: 200, body: profile(banned) } } : {}
  const fetchResult = mockFetch({
    'GET /api/auth/me': { status: 200, body: session },
    ...profileRoute,
    ...roadmapRoutes,
    ...routes,
  })
  renderWithProviders(
    <>
      <Routes>
        <Route path="/trilhas/enviar" element={<VideoUploadPage />} />
        <Route path="/videos/:id" element={<p>video page</p>} />
        <Route path="/trilhas/:id" element={<p>roadmap page</p>} />
      </Routes>
      <Location />
    </>,
    { initialEntries: [path] },
  )
  return fetchResult
}

function fillForm() {
  fireEvent.change(screen.getByLabelText(formLabels.urlLabel), { target: { value: ' https://youtu.be/dQw4w9WgXcQ ' } })
  fireEvent.change(screen.getByLabelText(formLabels.titleLabel), { target: { value: ' Bipartição de grafos com BFS ' } })
  fireEvent.change(screen.getByLabelText(formLabels.durationLabel), { target: { value: '11:20' } })
}

test('a user sees the crumbs, one h1, the lead and the approval alert on top of the form', async () => {
  renderUpload(marina, '/trilhas/enviar')

  const select = await screen.findByLabelText(formLabels.roadmapLabel)
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(labels.title)
  expect(screen.getByText(labels.lead)).toBeInTheDocument()
  const crumbs = screen.getByRole('navigation', { name: ptBR.breadcrumbs.label })
  expect(crumbs.querySelector('a')).toHaveAttribute('href', '/trilhas')
  expect(crumbs.querySelector('[aria-current="page"]')).toHaveTextContent(labels.title)

  const alert = screen.getByRole('note')
  expect(alert).toHaveClass('ec-alert', 'ec-b-warning')
  expect(alert).toHaveTextContent(labels.approvalStrong)
  expect(alert.closest('form')?.firstElementChild).toBe(alert)
  expect(Array.from(select.querySelectorAll('option')).map((option) => option.textContent)).toEqual([
    formLabels.roadmapPlaceholder,
    'Grafos',
    'Grafos › Busca em largura e profundidade',
  ])
  expect(select).toHaveValue('')
  expect(screen.getByRole('button', { name: labels.submitForApproval })).toBeInTheDocument()
})

test('an admin gets no approval alert, no profile request and a publish button', async () => {
  const { calls } = renderUpload(admin, '/trilhas/enviar')

  expect(await screen.findByRole('button', { name: labels.publish })).toBeInTheDocument()
  expect(screen.queryByRole('note')).toBeNull()
  expect(calls('GET /api/users/me')).toHaveLength(0)
})

test('?trilha= preselects a known roadmap and ignores unknown or malformed values', async () => {
  renderUpload(marina, '/trilhas/enviar?trilha=7')
  expect(await screen.findByLabelText(formLabels.roadmapLabel)).toHaveValue('7')
})

test.each(['99', '7abc', '-7', 'javascript:alert(1)'])('?trilha=%s leaves the roadmap unselected', async (value) => {
  renderUpload(marina, `/trilhas/enviar?trilha=${encodeURIComponent(value)}`)
  expect(await screen.findByLabelText(formLabels.roadmapLabel)).toHaveValue('')
})

test('submitting creates the video with a trimmed body, toasts and opens the video', async () => {
  const { calls } = renderUpload(marina, '/trilhas/enviar?trilha=7', {
    'POST /api/videos': { status: 201, body: createdVideo() },
  })
  await screen.findByLabelText(formLabels.roadmapLabel)
  fillForm()
  fireEvent.click(screen.getByRole('button', { name: labels.submitForApproval }))

  await findToast(ptBR.toasts.videoSubmitted)
  expect(sentJson(calls('POST /api/videos')[0])).toEqual({
    url: 'https://youtu.be/dQw4w9WgXcQ',
    title: 'Bipartição de grafos com BFS',
    durationSeconds: 680,
    roadmapId: 7,
  })
  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/videos/42'))
})

test('an admin publish toasts "Vídeo publicado"', async () => {
  renderUpload(admin, '/trilhas/enviar?trilha=3', {
    'POST /api/videos': { status: 201, body: createdVideo({ roadmapId: 3, status: 'Approved' }) },
  })
  await screen.findByLabelText(formLabels.roadmapLabel)
  fillForm()
  fireEvent.click(screen.getByRole('button', { name: labels.publish }))

  await findToast(ptBR.toasts.videoPublished)
  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/videos/42'))
})

test('cancel goes back to the preselected roadmap', async () => {
  renderUpload(marina, '/trilhas/enviar?trilha=7')
  fireEvent.click(await screen.findByRole('button', { name: formLabels.cancel }))
  expect(screen.getByTestId('location')).toHaveTextContent('/trilhas/7')
})

test('another API error stays inline in the form', async () => {
  renderUpload(marina, '/trilhas/enviar?trilha=7', {
    'POST /api/videos': { status: 404, body: { title: 'Not Found', detail: 'Roadmap not found.' } },
  })
  await screen.findByLabelText(formLabels.roadmapLabel)
  fillForm()
  fireEvent.click(screen.getByRole('button', { name: labels.submitForApproval }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Roadmap not found.')
  expect(screen.getByLabelText(formLabels.titleLabel)).toBeInTheDocument()
})

function expectBlockedState() {
  const heading = screen.getByRole('heading', { level: 2, name: ptBR.states.uploadBlocked.title })
  const state = heading.closest('section')
  expect(state).toHaveClass('ec-state', 'ec-b-danger')
  expect(state?.querySelector('.ec-eyebrow')).toHaveTextContent(ptBR.states.uploadBlocked.code)
  expect(screen.getByRole('link', { name: ptBR.states.uploadBlocked.action })).toHaveAttribute('href', '/trilhas')
  expect(screen.queryByLabelText(formLabels.urlLabel)).toBeNull()
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(labels.title)
}

test('a banned user sees the blocked state from the profile', async () => {
  renderUpload(marina, '/trilhas/enviar', {}, true)
  await screen.findByRole('heading', { level: 2, name: ptBR.states.uploadBlocked.title })
  expectBlockedState()
  expect(screen.queryByText(labels.lead)).toBeNull()
})

test('a 403 on submit switches to the blocked state', async () => {
  renderUpload(marina, '/trilhas/enviar?trilha=7', {
    'POST /api/videos': { status: 403, body: { title: 'Forbidden', detail: 'You are banned from posting videos.' } },
  })
  await screen.findByLabelText(formLabels.roadmapLabel)
  fillForm()
  fireEvent.click(screen.getByRole('button', { name: labels.submitForApproval }))

  await screen.findByRole('heading', { level: 2, name: ptBR.states.uploadBlocked.title })
  expectBlockedState()
})
