import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import type { Me, Roadmap, RoadmapVideo } from '@/api/types'
import { ptBR } from '@/i18n/pt-BR'
import { RoadmapsPage } from '@/pages/RoadmapsPage'
import { mockFetch, sentJson, type FetchRoutes } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { findToast } from '@/test/toasts'

const labels = ptBR.roadmaps
const marina: Me = { id: 1, username: 'marinaalves', email: 'marina@example.com', role: 'user', githubName: null }
const admin: Me = { id: 50, username: 'prof', email: 'prof@example.com', role: 'admin', githubName: null }
const anonymous = { status: 401, body: { title: 'Unauthorized' } }

const video = (id: number, durationSeconds: number): RoadmapVideo => ({
  id,
  title: `Vídeo ${id}`,
  url: `https://www.youtube.com/watch?v=abcdefghij${id}`,
  durationSeconds,
  position: id,
  status: 'Approved',
  authorId: 1,
  authorUsername: 'marinaalves',
  rejectionReason: null,
})

const roadmap = (id: number, title: string, overrides: Partial<Roadmap> = {}): Roadmap => ({
  id,
  title,
  isOpenAccess: true,
  position: id,
  parentId: null,
  children: [],
  videos: [],
  ...overrides,
})

const fundamentals = roadmap(1, 'Fundamentos de C++', { videos: [video(1, 600), video(2, 900)] })
const graphs = roadmap(3, 'Grafos', {
  isOpenAccess: false,
  videos: [video(3, 3 * 3600), video(4, 4 * 3600 + 5 * 60)],
  children: [
    { id: 7, title: 'Busca em largura e profundidade', isOpenAccess: false, position: 0 },
    { id: 8, title: 'Caminhos mínimos', isOpenAccess: false, position: 1 },
  ],
})

function RoadmapLocation() {
  return <p data-testid="location">{useLocation().pathname}</p>
}

function renderRoadmaps(session: Me | null, routes: FetchRoutes) {
  const sessionRoute = session ? { status: 200, body: session } : anonymous
  const fetchResult = mockFetch({ 'GET /api/auth/me': sessionRoute, ...routes })
  return {
    ...fetchResult,
    ...renderWithProviders(
      <Routes>
        <Route path="/trilhas" element={<RoadmapsPage />} />
        <Route path="/trilhas/:id" element={<RoadmapLocation />} />
      </Routes>,
      { initialEntries: ['/trilhas'] },
    ),
  }
}

const listRoute = (roadmaps: Roadmap[]): FetchRoutes => ({ 'GET /api/roadmaps': { status: 200, body: roadmaps } })

async function findCard(title: string) {
  const link = await screen.findByRole('link', { name: title })
  return link.closest('li') as HTMLElement
}

test('a visitor sees one h1, the visitor alert and the login link back to the roadmaps', async () => {
  renderRoadmaps(null, listRoute([fundamentals]))
  await findCard(fundamentals.title)

  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(screen.getByRole('heading', { level: 1, name: labels.title })).toBeInTheDocument()
  expect(screen.getByRole('note')).toHaveTextContent(
    `${labels.visitorAlertBefore}${labels.visitorAlertStrong}${labels.visitorAlertAfter}`,
  )
  expect(screen.getByRole('link', { name: ptBR.login.signIn })).toHaveAttribute(
    'href',
    `/api/auth/login?returnUrl=${encodeURIComponent('/trilhas')}`,
  )
  expect(screen.queryByRole('link', { name: labels.uploadVideo })).toBeNull()
})

test('a user sees "Enviar vídeo" and no visitor alert', async () => {
  renderRoadmaps(marina, listRoute([fundamentals]))
  await findCard(fundamentals.title)

  expect(screen.getByRole('link', { name: labels.uploadVideo })).toHaveAttribute('href', '/trilhas/enviar')
  expect(screen.queryByRole('note')).toBeNull()
  expect(screen.queryByRole('link', { name: ptBR.login.signIn })).toBeNull()
})

test('an admin gets "Nova trilha" and a disabled "Salvar ordem", without the upload link or the visitor alert', async () => {
  renderRoadmaps(admin, listRoute([fundamentals]))
  const card = await findCard(fundamentals.title)

  expect(screen.getByRole('button', { name: labels.newRoadmap })).toBeEnabled()
  expect(screen.getByRole('button', { name: labels.saveOrder })).toBeDisabled()
  expect(screen.queryByRole('link', { name: labels.uploadVideo })).toBeNull()
  expect(screen.queryByRole('note')).toBeNull()
  expect(card).toHaveAttribute('draggable', 'true')
  expect(card.querySelector('.ec-handle')).toHaveAttribute('aria-hidden', 'true')
  expect(within(card).getByRole('button', { name: labels.editRoadmap })).toBeInTheDocument()
})

test('learners get no reorder or edit controls', async () => {
  renderRoadmaps(marina, listRoute([fundamentals]))
  const card = await findCard(fundamentals.title)

  expect(card).not.toHaveAttribute('draggable')
  expect(within(card).queryByRole('button')).toBeNull()
  expect(screen.queryByRole('button', { name: labels.newRoadmap })).toBeNull()
})

test('cards show the position, access badge, link, meta counts and total duration', async () => {
  renderRoadmaps(marina, listRoute([fundamentals, graphs]))
  const fundamentalsCard = await findCard(fundamentals.title)
  const graphsCard = await findCard(graphs.title)

  expect(screen.getAllByRole('listitem').filter((item) => item.classList.contains('ec-card'))).toHaveLength(2)
  expect(within(fundamentalsCard).getByText('01')).toHaveClass('ec-num')
  expect(within(graphsCard).getByText('02')).toHaveClass('ec-num')
  expect(within(fundamentalsCard).getByText(ptBR.badges.openAccess)).toHaveClass('ec-badge', 'ec-b-success')
  expect(within(graphsCard).getByText(ptBR.badges.restricted)).toHaveClass('ec-badge', 'ec-b-neutral')
  expect(within(fundamentalsCard).getByRole('link', { name: fundamentals.title })).toHaveAttribute('href', '/trilhas/1')
  expect(within(fundamentalsCard).getByRole('heading', { level: 2 })).toHaveTextContent(fundamentals.title)

  expect(within(fundamentalsCard).getByText('2 vídeos')).toBeInTheDocument()
  expect(within(fundamentalsCard).getByText('25min')).toBeInTheDocument()
  expect(within(fundamentalsCard).queryByText(/subtrilha/)).toBeNull()
  expect(within(graphsCard).getByText('7h 05min')).toBeInTheDocument()
  expect(within(graphsCard).getByText('2 subtrilhas')).toBeInTheDocument()
})

test('child roadmaps are linked under their parent card', async () => {
  renderRoadmaps(null, listRoute([graphs]))
  const card = await findCard(graphs.title)

  const childLinks = within(card).getAllByRole('link').slice(1)
  expect(childLinks.map((link) => link.textContent)).toEqual(['Busca em largura e profundidade', 'Caminhos mínimos'])
  expect(childLinks.map((link) => link.getAttribute('href'))).toEqual(['/trilhas/7', '/trilhas/8'])
})

test('an empty list shows the empty state', async () => {
  renderRoadmaps(marina, listRoute([]))
  expect(await screen.findByRole('heading', { name: labels.empty.title })).toBeInTheDocument()
  expect(screen.getByText(labels.empty.text)).toBeInTheDocument()
})

test('an error shows the API detail and retries', async () => {
  const { calls } = renderRoadmaps(marina, {
    'GET /api/roadmaps': [
      { status: 500, body: { title: 'Server error', detail: 'Database unavailable.' } },
      { status: 200, body: [fundamentals] },
    ],
  })
  expect(await screen.findByText('Database unavailable.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: ptBR.states.error.retry }))

  expect(await screen.findByRole('link', { name: fundamentals.title })).toBeInTheDocument()
  expect(calls('GET /api/roadmaps')).toHaveLength(2)
})

const structures = roadmap(2, 'Estruturas de dados')
const indexedRoots = [
  { ...fundamentals, position: 0 },
  { ...structures, position: 1 },
  { ...graphs, position: 2 },
]

const cardNumbers = () =>
  screen.getAllByRole('heading', { level: 2 }).map((heading) => {
    const card = heading.closest('li') as HTMLElement
    return `${within(card).getByText(/^\d{2}$/).textContent} ${heading.textContent}`
  })

test('the move buttons reorder the numbers and enable "Salvar ordem"', async () => {
  renderRoadmaps(admin, listRoute(indexedRoots))
  const card = await findCard(graphs.title)

  fireEvent.click(within(card).getByRole('button', { name: ptBR.reorder.moveUp }))

  expect(cardNumbers()).toEqual(['01 Fundamentos de C++', '02 Grafos', '03 Estruturas de dados'])
  expect(screen.getByText(ptBR.reorder.movedRoadmap(graphs.title, 2))).toHaveAttribute('aria-live', 'polite')
  expect(screen.getByRole('button', { name: labels.saveOrder })).toBeEnabled()
})

test('"Salvar ordem" sends one full PUT per changed root and refetches the list', async () => {
  const { calls } = renderRoadmaps(admin, {
    'GET /api/roadmaps': [
      { status: 200, body: indexedRoots },
      { status: 200, body: [indexedRoots[0], { ...graphs, position: 1 }, { ...structures, position: 2 }] },
    ],
    'PUT /api/roadmaps/3': { status: 200, body: { ...graphs, position: 1 } },
    'PUT /api/roadmaps/2': { status: 200, body: { ...structures, position: 2 } },
  })
  const card = await findCard(graphs.title)
  fireEvent.click(within(card).getByRole('button', { name: ptBR.reorder.moveUp }))
  fireEvent.click(screen.getByRole('button', { name: labels.saveOrder }))

  expect(await findToast(ptBR.toasts.orderSaved)).toBeInTheDocument()
  expect(calls('PUT /api/roadmaps/1')).toHaveLength(0)
  expect(sentJson(calls('PUT /api/roadmaps/3')[0])).toEqual({ title: 'Grafos', isOpenAccess: false, parentId: null, position: 1 })
  expect(sentJson(calls('PUT /api/roadmaps/2')[0])).toEqual({
    title: 'Estruturas de dados',
    isOpenAccess: true,
    parentId: null,
    position: 2,
  })
  await waitFor(() => expect(calls('GET /api/roadmaps')).toHaveLength(2))
  await waitFor(() => expect(screen.getByRole('button', { name: labels.saveOrder })).toBeDisabled())
  expect(cardNumbers()).toEqual(['01 Fundamentos de C++', '02 Grafos', '03 Estruturas de dados'])
})

test('a failed save shows an error toast and refetches the saved order', async () => {
  const { calls } = renderRoadmaps(admin, {
    'GET /api/roadmaps': { status: 200, body: indexedRoots },
    'PUT /api/roadmaps/3': { status: 409, body: { status: 409, detail: 'Roadmap changed.' } },
    'PUT /api/roadmaps/2': { status: 200, body: { ...structures, position: 2 } },
  })
  const card = await findCard(graphs.title)
  fireEvent.click(within(card).getByRole('button', { name: ptBR.reorder.moveUp }))
  fireEvent.click(screen.getByRole('button', { name: labels.saveOrder }))

  const toast = await findToast(ptBR.toasts.orderFailed)
  expect(toast).toHaveTextContent('Roadmap changed.')
  await waitFor(() => expect(calls('GET /api/roadmaps')).toHaveLength(2))
})

test('"Editar trilha" sends a full PUT keeping the parent and position', async () => {
  const renamed = { ...graphs, position: 2, title: 'Grafos avançados', isOpenAccess: true }
  const { calls } = renderRoadmaps(admin, {
    'GET /api/roadmaps': [{ status: 200, body: indexedRoots }, { status: 200, body: [indexedRoots[0], indexedRoots[1], renamed] }],
    'PUT /api/roadmaps/3': { status: 200, body: renamed },
  })
  const card = await findCard(graphs.title)
  fireEvent.click(within(card).getByRole('button', { name: labels.editRoadmap }))

  const dialog = await screen.findByRole('dialog', { name: ptBR.dialogs.roadmap.editTitle })
  const titleInput = within(dialog).getByLabelText(ptBR.dialogs.roadmap.titleLabel)
  expect(titleInput).toHaveValue('Grafos')
  expect(within(dialog).getByLabelText(ptBR.dialogs.roadmap.openAccess)).not.toBeChecked()
  fireEvent.change(titleInput, { target: { value: '  Grafos avançados ' } })
  fireEvent.click(within(dialog).getByLabelText(ptBR.dialogs.roadmap.openAccess))
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.roadmap.editConfirm }))

  expect(await findToast(ptBR.toasts.roadmapUpdated)).toHaveTextContent('Grafos avançados')
  expect(sentJson(calls('PUT /api/roadmaps/3')[0])).toEqual({
    title: 'Grafos avançados',
    isOpenAccess: true,
    parentId: null,
    position: 2,
  })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(await screen.findByRole('link', { name: 'Grafos avançados' })).toBeInTheDocument()
})

test('"Nova trilha" creates a root at the end and opens it', async () => {
  const created = roadmap(9, 'Geometria computacional', { position: 3 })
  const { calls } = renderRoadmaps(admin, {
    'GET /api/roadmaps': { status: 200, body: indexedRoots },
    'POST /api/roadmaps': { status: 201, body: created },
  })
  await findCard(graphs.title)
  fireEvent.click(screen.getByRole('button', { name: labels.newRoadmap }))

  const dialog = await screen.findByRole('dialog', { name: ptBR.dialogs.roadmap.createTitle })
  fireEvent.change(within(dialog).getByLabelText(ptBR.dialogs.roadmap.titleLabel), {
    target: { value: 'Geometria computacional' },
  })
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.roadmap.createConfirm }))

  expect(await screen.findByTestId('location')).toHaveTextContent('/trilhas/9')
  expect(await findToast(ptBR.toasts.roadmapCreated)).toHaveTextContent('Geometria computacional')
  expect(sentJson(calls('POST /api/roadmaps')[0])).toEqual({
    title: 'Geometria computacional',
    isOpenAccess: false,
    parentId: null,
    position: 3,
  })
})

test('a failed create shows the API detail inside the dialog', async () => {
  renderRoadmaps(admin, {
    'GET /api/roadmaps': { status: 200, body: indexedRoots },
    'POST /api/roadmaps': { status: 400, body: { status: 400, detail: 'The roadmap title cannot be blank.' } },
  })
  await findCard(graphs.title)
  fireEvent.click(screen.getByRole('button', { name: labels.newRoadmap }))
  const dialog = await screen.findByRole('dialog', { name: ptBR.dialogs.roadmap.createTitle })
  fireEvent.change(within(dialog).getByLabelText(ptBR.dialogs.roadmap.titleLabel), { target: { value: 'X' } })
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.roadmap.createConfirm }))

  expect(await within(dialog).findByRole('alert')).toHaveTextContent('The roadmap title cannot be blank.')
})
