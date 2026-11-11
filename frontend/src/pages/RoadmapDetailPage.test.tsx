import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import type { Me, Roadmap, RoadmapVideo } from '@/api/types'
import { ptBR } from '@/i18n/pt-BR'
import { RoadmapDetailPage } from '@/pages/RoadmapDetailPage'
import { mockFetch, sentJson, type FetchRoutes } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { findToast } from '@/test/toasts'

const labels = ptBR.roadmaps
const marina: Me = { id: 1, username: 'marinaalves', email: 'marina@example.com', role: 'user', githubName: null }
const admin: Me = { id: 50, username: 'prof', email: 'prof@example.com', role: 'admin', githubName: null }
const anonymous = { status: 401, body: { title: 'Unauthorized' } }
const notFound = { status: 404, body: { title: 'Not Found', detail: 'Roadmap not found.' } }

const video = (id: number, durationSeconds: number, overrides: Partial<RoadmapVideo> = {}): RoadmapVideo => ({
  id,
  title: `Vídeo ${id}`,
  url: `https://www.youtube.com/watch?v=abcdefghij${id}`,
  durationSeconds,
  position: id,
  status: 'Approved',
  authorId: 1,
  authorUsername: 'marinaalves',
  rejectionReason: null,
  ...overrides,
})

const roadmap = (id: number, title: string, overrides: Partial<Roadmap> = {}): Roadmap => ({
  id,
  title,
  isOpenAccess: false,
  position: 0,
  parentId: null,
  children: [],
  videos: [],
  ...overrides,
})

const graphs = roadmap(3, 'Grafos', {
  position: 2,
  videos: [video(1, 3 * 3600), video(2, 4 * 3600 + 5 * 60)],
  children: [
    { id: 7, title: 'Busca em largura e profundidade', isOpenAccess: false, position: 0 },
    { id: 8, title: 'Caminhos mínimos', isOpenAccess: false, position: 1 },
  ],
})
const search = roadmap(7, 'Busca em largura e profundidade', {
  parentId: 3,
  videos: [video(3, 600), video(4, 900)],
  children: [{ id: 9, title: 'BFS 0-1', isOpenAccess: false, position: 0 }],
})
const shortestPaths = roadmap(8, 'Caminhos mínimos', { parentId: 3, position: 1, videos: [video(5, 45 * 60)] })
const zeroOneBfs = roadmap(9, 'BFS 0-1', {
  parentId: 7,
  videos: [
    video(10, 18 * 60 + 42),
    video(11, 12 * 60 + 48, { status: 'Pending' }),
    video(12, 11 * 60 + 20, { status: 'Rejected', rejectionReason: 'áudio inaudível após 03:10' }),
  ],
})

const roadmapRoute = (detail: Roadmap): FetchRoutes => ({
  [`GET /api/roadmaps/${detail.id}`]: { status: 200, body: detail },
})

function Location() {
  return <p data-testid="location">{useLocation().pathname}</p>
}

function renderDetail(session: Me | null, path: string, routes: FetchRoutes) {
  const sessionRoute = session ? { status: 200, body: session } : anonymous
  const fetchResult = mockFetch({ 'GET /api/auth/me': sessionRoute, ...routes })
  return {
    ...fetchResult,
    ...renderWithProviders(
      <Routes>
        <Route path="/trilhas/:id" element={<RoadmapDetailPage />} />
        <Route path="*" element={<Location />} />
      </Routes>,
      { initialEntries: [path] },
    ),
  }
}

test('a child of a child shows the full crumbs, one h1 and the parent lead', async () => {
  renderDetail(marina, '/trilhas/9', { ...roadmapRoute(zeroOneBfs), ...roadmapRoute(search), ...roadmapRoute(graphs) })

  const crumbs = await screen.findByRole('navigation', { name: ptBR.breadcrumbs.label })
  await within(crumbs).findByRole('link', { name: graphs.title })
  expect(within(crumbs).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
    '/trilhas',
    '/trilhas/3',
    '/trilhas/7',
  ])
  expect(within(crumbs).getByText(zeroOneBfs.title)).toHaveAttribute('aria-current', 'page')
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(zeroOneBfs.title)
  expect(screen.getByText(labels.childLead(search.title))).toHaveClass('ec-lead')
})

test('a root shows the access badge, meta with order and subtrilha cards with their counts', async () => {
  renderDetail(marina, '/trilhas/3', {
    ...roadmapRoute(graphs),
    ...roadmapRoute(search),
    ...roadmapRoute(shortestPaths),
  })

  expect(await screen.findByRole('heading', { level: 1, name: graphs.title })).toBeInTheDocument()
  expect(screen.queryByText(/^Subtrilha de/)).toBeNull()
  expect(screen.getByText(ptBR.badges.restricted)).toHaveClass('ec-badge', 'ec-b-neutral')
  expect(screen.getByText('2 vídeos · 7h 05min · ordem 03')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: labels.uploadVideo })).toHaveAttribute('href', '/trilhas/enviar?trilha=3')

  const childrenSection = screen.getByRole('heading', { level: 2, name: labels.childrenTitle }).closest('section')
  const cards = within(childrenSection as HTMLElement).getAllByRole('link')
  expect(cards.map((card) => card.getAttribute('href'))).toEqual(['/trilhas/7', '/trilhas/8'])
  expect(await within(cards[0]).findByText('2 vídeos · 25min')).toBeInTheDocument()
  expect(await within(cards[1]).findByText('1 vídeo · 45min')).toBeInTheDocument()
})

test('the author sees pending and rejected rows with their captions', async () => {
  renderDetail(marina, '/trilhas/9', { ...roadmapRoute(zeroOneBfs), ...roadmapRoute(search), ...roadmapRoute(graphs) })

  const videosHeading = await screen.findByRole('heading', { level: 2, name: labels.videosTitle })
  const rows = within(videosHeading.closest('section') as HTMLElement).getAllByRole('link')
  expect(rows.map((row) => row.getAttribute('href'))).toEqual(['/videos/10', '/videos/11', '/videos/12'])
  expect(within(rows[0]).getByText('01')).toHaveClass('ec-num')
  expect(within(rows[0]).getByText('18:42')).toBeInTheDocument()
  expect(within(rows[0]).queryByText(ptBR.badges.pending)).toBeNull()
  expect(within(rows[1]).getByText(ptBR.badges.pending)).toHaveClass('ec-b-warning')
  expect(within(rows[1]).getByText(labels.pendingCaption)).toBeInTheDocument()
  expect(within(rows[2]).getByText(ptBR.badges.rejected)).toHaveClass('ec-b-danger')
  expect(within(rows[2]).getByText(labels.rejectionCaption('áudio inaudível após 03:10'))).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: labels.childrenTitle })).toBeNull()
})

test('a visitor sees video links to login and no upload link', async () => {
  const openRoot = roadmap(4, 'Fundamentos de C++', { isOpenAccess: true, videos: [video(20, 600)] })
  renderDetail(null, '/trilhas/4', roadmapRoute(openRoot))

  const row = await screen.findByRole('link', { name: /Vídeo 20/ })
  expect(row).toHaveAttribute('href', `/?returnUrl=${encodeURIComponent('/videos/20')}`)
  expect(screen.getByText(ptBR.badges.openAccess)).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: labels.uploadVideo })).toBeNull()
})

test('a roadmap without videos shows the empty text', async () => {
  renderDetail(marina, '/trilhas/5', roadmapRoute(roadmap(5, 'Vazia')))
  expect(await screen.findByText(labels.noVideos)).toBeInTheDocument()
})

test('a 404 shows the not found state to a user', async () => {
  renderDetail(marina, '/trilhas/99', { 'GET /api/roadmaps/99': notFound })
  expect(await screen.findByRole('heading', { name: ptBR.states.notFound.title })).toBeInTheDocument()
})

test('a 404 asks a visitor to sign in and come back', async () => {
  renderDetail(null, '/trilhas/99', { 'GET /api/roadmaps/99': notFound })
  expect(await screen.findByRole('heading', { name: labels.restricted.title })).toBeInTheDocument()
  expect(screen.getByText(labels.restricted.code)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: ptBR.states.sessionExpired.action })).toHaveAttribute(
    'href',
    `/api/auth/login?returnUrl=${encodeURIComponent('/trilhas/99')}`,
  )
})

test('an invalid id shows the not found state without requests to the roadmap', async () => {
  const { calls } = renderDetail(marina, '/trilhas/abc', {})
  expect(await screen.findByRole('heading', { name: ptBR.states.notFound.title })).toBeInTheDocument()
  expect(calls('GET /api/roadmaps/0')).toHaveLength(0)
})

const adminGraphs = roadmap(3, 'Grafos', {
  position: 2,
  videos: [
    video(1, 600, { position: 0, title: 'BFS' }),
    video(2, 600, { position: 1, title: 'Grid como grafo' }),
    video(6, 600, { position: 2, title: 'Pendente', status: 'Pending' }),
    video(4, 600, { position: 3, title: 'DFS' }),
  ],
})

const videoSection = () =>
  screen.getByRole('heading', { level: 2, name: labels.videosTitle }).closest('section') as HTMLElement

const rowTitles = () =>
  within(videoSection())
    .getAllByRole('listitem')
    .map((row) => `${within(row).getByText(/^\d{2}$/).textContent} ${within(row).getByRole('link').textContent}`)

const rowOf = (title: string) => within(videoSection()).getByRole('link', { name: title }).closest('li') as HTMLElement

test('an admin gets edit, remove, new subtrilha and upload actions', async () => {
  renderDetail(admin, '/trilhas/3', roadmapRoute(adminGraphs))
  await screen.findByRole('heading', { level: 1, name: adminGraphs.title })

  expect(screen.getByRole('button', { name: ptBR.authorActions.edit })).toHaveClass('ec-btn--secondary')
  expect(screen.getByRole('button', { name: ptBR.authorActions.remove })).toHaveClass('ec-btn--danger-quiet')
  expect(screen.getByRole('button', { name: labels.newChildRoadmap })).toHaveClass('ec-btn--primary')
  expect(screen.getByRole('link', { name: labels.uploadVideo })).toHaveAttribute('href', '/trilhas/enviar?trilha=3')
})

test('an admin sees only approved videos with reorder controls and the reorder hint', async () => {
  renderDetail(admin, '/trilhas/3', roadmapRoute(adminGraphs))
  await screen.findByRole('heading', { level: 1, name: adminGraphs.title })

  expect(rowTitles()).toEqual(['01 BFS', '02 Grid como grafo', '03 DFS'])
  expect(screen.queryByText('Pendente')).toBeNull()
  expect(screen.getByText('3 vídeos · 30min · ordem 03')).toBeInTheDocument()
  expect(screen.getByRole('note')).toHaveTextContent(
    `${labels.reorderHintBefore}${labels.reorderHintStrong}${labels.reorderHintAfter}`,
  )
  const firstRow = rowOf('BFS')
  expect(firstRow).toHaveAttribute('draggable', 'true')
  expect(within(firstRow).getByRole('link', { name: 'BFS' })).toHaveAttribute('href', '/videos/1')
  expect(within(firstRow).getByRole('button', { name: ptBR.reorder.moveUp })).toBeDisabled()
  expect(screen.getByRole('button', { name: labels.saveOrder })).toBeDisabled()
  expect(screen.getByRole('button', { name: labels.discardOrder })).toBeDisabled()
})

test('"Salvar ordem" places only the changed videos and refetches the roadmap', async () => {
  const { calls } = renderDetail(admin, '/trilhas/3', {
    'GET /api/roadmaps/3': [{ status: 200, body: adminGraphs }],
    'PUT /api/videos/4/placement': { status: 200, body: {} },
    'PUT /api/videos/2/placement': { status: 200, body: {} },
  })
  await screen.findByRole('heading', { level: 1, name: adminGraphs.title })

  fireEvent.click(within(rowOf('DFS')).getByRole('button', { name: ptBR.reorder.moveUp }))
  expect(rowTitles()).toEqual(['01 BFS', '02 DFS', '03 Grid como grafo'])
  expect(screen.getByText(ptBR.reorder.movedVideo('DFS', 2))).toHaveAttribute('aria-live', 'polite')
  fireEvent.click(screen.getByRole('button', { name: labels.saveOrder }))

  expect(await findToast(ptBR.toasts.orderSaved)).toBeInTheDocument()
  expect(calls('PUT /api/videos/1/placement')).toHaveLength(0)
  expect(sentJson(calls('PUT /api/videos/4/placement')[0])).toEqual({ roadmapId: 3, position: 1 })
  expect(sentJson(calls('PUT /api/videos/2/placement')[0])).toEqual({ roadmapId: 3, position: 2 })
  await waitFor(() => expect(calls('GET /api/roadmaps/3')).toHaveLength(2))
})

test('"Descartar" restores the saved order', async () => {
  renderDetail(admin, '/trilhas/3', roadmapRoute(adminGraphs))
  await screen.findByRole('heading', { level: 1, name: adminGraphs.title })

  fireEvent.click(within(rowOf('BFS')).getByRole('button', { name: ptBR.reorder.moveDown }))
  expect(rowTitles()).toEqual(['01 Grid como grafo', '02 BFS', '03 DFS'])
  fireEvent.click(screen.getByRole('button', { name: labels.discardOrder }))

  expect(rowTitles()).toEqual(['01 BFS', '02 Grid como grafo', '03 DFS'])
  expect(screen.getByRole('button', { name: labels.saveOrder })).toBeDisabled()
})

test('"Nova subtrilha" creates a child at the end and opens it', async () => {
  const created = roadmap(11, 'Fluxo', { parentId: 3, position: 2 })
  const { calls } = renderDetail(admin, '/trilhas/3', {
    ...roadmapRoute(graphs),
    ...roadmapRoute(search),
    ...roadmapRoute(shortestPaths),
    ...roadmapRoute(created),
    'POST /api/roadmaps': { status: 201, body: created },
    'GET /api/roadmaps': { status: 200, body: [graphs] },
  })
  await screen.findByRole('heading', { level: 1, name: graphs.title })
  fireEvent.click(screen.getByRole('button', { name: labels.newChildRoadmap }))

  const dialog = await screen.findByRole('dialog', { name: ptBR.dialogs.roadmap.createChildTitle })
  fireEvent.change(within(dialog).getByLabelText(ptBR.dialogs.roadmap.titleLabel), { target: { value: ' Fluxo ' } })
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.roadmap.createChildConfirm }))

  expect(await findToast(ptBR.toasts.roadmapCreated)).toHaveTextContent('Fluxo')
  expect(sentJson(calls('POST /api/roadmaps')[0])).toEqual({
    title: 'Fluxo',
    isOpenAccess: false,
    parentId: 3,
    position: 2,
  })
  expect(await screen.findByRole('heading', { level: 1, name: 'Fluxo' })).toBeInTheDocument()
})

test('"Editar" sends a full PUT keeping the parent and position', async () => {
  const renamed = { ...shortestPaths, title: 'Caminhos mínimos avançados' }
  const { calls } = renderDetail(admin, '/trilhas/8', {
    ...roadmapRoute(shortestPaths),
    ...roadmapRoute(graphs),
    'PUT /api/roadmaps/8': { status: 200, body: renamed },
    'GET /api/roadmaps': { status: 200, body: [graphs] },
  })
  await screen.findByRole('heading', { level: 1, name: shortestPaths.title })
  fireEvent.click(screen.getByRole('button', { name: ptBR.authorActions.edit }))

  const dialog = await screen.findByRole('dialog', { name: ptBR.dialogs.roadmap.editTitle })
  fireEvent.change(within(dialog).getByLabelText(ptBR.dialogs.roadmap.titleLabel), {
    target: { value: 'Caminhos mínimos avançados' },
  })
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.roadmap.editConfirm }))

  expect(await findToast(ptBR.toasts.roadmapUpdated)).toHaveTextContent('Caminhos mínimos avançados')
  expect(sentJson(calls('PUT /api/roadmaps/8')[0])).toEqual({
    title: 'Caminhos mínimos avançados',
    isOpenAccess: false,
    parentId: 3,
    position: 1,
  })
  expect(await screen.findByRole('heading', { level: 1, name: 'Caminhos mínimos avançados' })).toBeInTheDocument()
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

test('a 409 on remove shows the API detail inside the dialog', async () => {
  renderDetail(admin, '/trilhas/3', {
    ...roadmapRoute(adminGraphs),
    'DELETE /api/roadmaps/3': {
      status: 409,
      body: { status: 409, detail: 'The roadmap still has videos; move or delete them first.' },
    },
  })
  await screen.findByRole('heading', { level: 1, name: adminGraphs.title })
  fireEvent.click(screen.getByRole('button', { name: ptBR.authorActions.remove }))

  const dialog = await screen.findByRole('dialog', { name: ptBR.dialogs.removeRoadmap.title('Grafos') })
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.removeRoadmap.confirm }))

  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    'The roadmap still has videos; move or delete them first.',
  )
  expect(screen.getByRole('heading', { level: 1, name: adminGraphs.title, hidden: true })).toBeInTheDocument()
})

test('removing a subtrilha toasts, opens the parent and drops its cache', async () => {
  const empty = roadmap(12, 'Vazia', { parentId: 3 })
  const { queryClient } = renderDetail(admin, '/trilhas/12', {
    ...roadmapRoute(empty),
    ...roadmapRoute(graphs),
    ...roadmapRoute(search),
    ...roadmapRoute(shortestPaths),
    'DELETE /api/roadmaps/12': { status: 204 },
    'GET /api/roadmaps': { status: 200, body: [graphs] },
  })
  await screen.findByRole('heading', { level: 1, name: empty.title })
  fireEvent.click(screen.getByRole('button', { name: ptBR.authorActions.remove }))
  const dialog = await screen.findByRole('dialog', { name: ptBR.dialogs.removeRoadmap.title('Vazia') })
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.removeRoadmap.confirm }))

  expect(await findToast(ptBR.toasts.roadmapRemoved)).toHaveTextContent('Vazia')
  expect(await screen.findByRole('heading', { level: 1, name: graphs.title })).toBeInTheDocument()
  await waitFor(() => expect(queryClient.getQueryData(['roadmaps', 12])).toBeUndefined())
})

test('removing a root goes back to the roadmaps list', async () => {
  const empty = roadmap(13, 'Vazia')
  renderDetail(admin, '/trilhas/13', {
    ...roadmapRoute(empty),
    'DELETE /api/roadmaps/13': { status: 204 },
    'GET /api/roadmaps': { status: 200, body: [] },
  })
  await screen.findByRole('heading', { level: 1, name: empty.title })
  fireEvent.click(screen.getByRole('button', { name: ptBR.authorActions.remove }))
  const dialog = await screen.findByRole('dialog', { name: ptBR.dialogs.removeRoadmap.title('Vazia') })
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.removeRoadmap.confirm }))

  expect(await findToast(ptBR.toasts.roadmapRemoved)).toBeInTheDocument()
  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/trilhas'))
})
