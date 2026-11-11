import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import type { Me, Roadmap, Video } from '@/api/types'
import { ptBR } from '@/i18n/pt-BR'
import { VideoEditPage } from '@/pages/VideoEditPage'
import { mockFetch, sentJson, type FetchRoutes } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { findToast } from '@/test/toasts'

const labels = ptBR.videoEdit
const formLabels = ptBR.videoForm
const marina: Me = { id: 1, username: 'marinaalves', email: 'marina@example.com', role: 'user', githubName: null }
const other: Me = { id: 3, username: 'jpedro', email: 'joao@example.com', role: 'user', githubName: null }
const admin: Me = { id: 50, username: 'prof', email: 'prof@example.com', role: 'admin', githubName: null }

const video = (overrides: Partial<Video> = {}): Video => ({
  id: 11,
  url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  title: 'BFS: ideia e implementação',
  durationSeconds: 18 * 60 + 42,
  likes: 48,
  dislikes: 2,
  authorId: 1,
  authorUsername: 'marinaalves',
  roadmapId: 9,
  position: 0,
  status: 'Approved',
  rejectionReason: null,
  ...overrides,
})

const roadmap = (id: number, title: string, parentId: number | null): Roadmap => ({
  id,
  title,
  isOpenAccess: true,
  position: 0,
  parentId,
  children: [],
  videos: [],
})

const roadmapRoutes: FetchRoutes = {
  'GET /api/roadmaps/9': { status: 200, body: roadmap(9, 'BFS', 3) },
  'GET /api/roadmaps/3': { status: 200, body: roadmap(3, 'Grafos', null) },
}

function Location() {
  const location = useLocation()
  return <p data-testid="location">{location.pathname}</p>
}

function renderEdit(session: Me, shown: Video, routes: FetchRoutes = {}) {
  const fetchResult = mockFetch({
    'GET /api/auth/me': { status: 200, body: session },
    [`GET /api/videos/${shown.id}`]: { status: 200, body: shown },
    ...roadmapRoutes,
    ...routes,
  })
  renderWithProviders(
    <>
      <Routes>
        <Route path="/videos/:id/editar" element={<VideoEditPage />} />
        <Route path="/videos/:id" element={<p>video page</p>} />
      </Routes>
      <Location />
    </>,
    { initialEntries: [`/videos/${shown.id}/editar`] },
  )
  return fetchResult
}

test('the form is prefilled, has no roadmap field and the crumbs end in the video and Editar', async () => {
  renderEdit(marina, video({ status: 'Pending' }))

  expect(await screen.findByLabelText(formLabels.urlLabel)).toHaveValue('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
  expect(screen.getByLabelText(formLabels.titleLabel)).toHaveValue('BFS: ideia e implementação')
  expect(screen.getByLabelText(formLabels.durationLabel)).toHaveValue('18:42')
  expect(screen.queryByLabelText(formLabels.roadmapLabel)).toBeNull()
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(labels.title)

  const crumbs = screen.getByRole('navigation', { name: ptBR.breadcrumbs.label })
  await waitFor(() =>
    expect(within(crumbs).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/trilhas',
      '/trilhas/3',
      '/trilhas/9',
      '/videos/11',
    ]),
  )
  expect(within(crumbs).getByText(labels.crumb)).toHaveAttribute('aria-current', 'page')
  expect(screen.queryByRole('note')).toBeNull()
})

test('a user editing an approved or rejected video is warned it returns to approval', async () => {
  renderEdit(marina, video({ status: 'Rejected', rejectionReason: 'áudio' }))
  const alert = await screen.findByRole('note')
  expect(alert).toHaveClass('ec-alert', 'ec-b-warning')
  expect(alert).toHaveTextContent(labels.reapprovalStrong)
})

test('an admin edits without the approval warning', async () => {
  renderEdit(admin, video())
  expect(await screen.findByRole('button', { name: labels.save })).toBeInTheDocument()
  expect(screen.queryByRole('note')).toBeNull()
})

test('saving sends the trimmed fields only, toasts and returns to the video', async () => {
  const { calls } = renderEdit(marina, video(), {
    'PUT /api/videos/11': { status: 200, body: video({ title: 'BFS revisado', durationSeconds: 680, status: 'Pending' }) },
  })

  fireEvent.change(await screen.findByLabelText(formLabels.titleLabel), { target: { value: '  BFS revisado ' } })
  fireEvent.change(screen.getByLabelText(formLabels.durationLabel), { target: { value: '11:20' } })
  fireEvent.click(screen.getByRole('button', { name: labels.save }))

  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/videos\/11$/))
  expect(sentJson(calls('PUT /api/videos/11')[0])).toEqual({
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    title: 'BFS revisado',
    durationSeconds: 680,
  })
  expect(await findToast(ptBR.toasts.videoUpdated)).toHaveTextContent('BFS revisado')
})

test('an API error stays inline on the form', async () => {
  renderEdit(marina, video(), {
    'PUT /api/videos/11': { status: 400, body: { title: 'Bad Request', detail: 'Invalid URL.' } },
  })
  fireEvent.click(await screen.findByRole('button', { name: labels.save }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Invalid URL.')
  expect(screen.getByTestId('location')).toHaveTextContent('/videos/11/editar')
})

test('cancel returns to the video', async () => {
  renderEdit(marina, video())
  fireEvent.click(await screen.findByRole('button', { name: formLabels.cancel }))
  expect(screen.getByTestId('location')).toHaveTextContent(/^\/videos\/11$/)
  expect(screen.getByText('video page')).toBeInTheDocument()
})

test('another user gets the forbidden state', async () => {
  renderEdit(other, video())
  expect(await screen.findByRole('heading', { name: ptBR.states.forbidden.title })).toBeInTheDocument()
  expect(screen.getByText(labels.forbiddenText)).toBeInTheDocument()
  expect(screen.queryByLabelText(formLabels.urlLabel)).toBeNull()
})

test('a 404 shows the not found state', async () => {
  mockFetch({
    'GET /api/auth/me': { status: 200, body: marina },
    'GET /api/videos/99': { status: 404, body: { title: 'Not Found', detail: 'Video not found.' } },
  })
  renderWithProviders(
    <Routes>
      <Route path="/videos/:id/editar" element={<VideoEditPage />} />
    </Routes>,
    { initialEntries: ['/videos/99/editar'] },
  )
  expect(await screen.findByRole('heading', { name: ptBR.states.notFound.title })).toBeInTheDocument()
})
