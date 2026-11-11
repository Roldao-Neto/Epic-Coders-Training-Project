import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { Me, Roadmap, RoadmapVideo, Video, VideoBannedUser } from '@/api/types'
import { RequireSession } from '@/auth/RequireSession'
import { ptBR } from '@/i18n/pt-BR'
import { ModerationPage } from '@/pages/ModerationPage'
import { mockFetch, sentJson, type FetchRoutes } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { findToast } from '@/test/toasts'

const labels = ptBR.moderation
const rejectLabels = ptBR.dialogs.rejectVideo
const banLabels = ptBR.dialogs.banUploader

const pendingVideo = (id: number, title: string, overrides: Partial<Video> = {}): Video => ({
  id,
  url: `https://www.youtube.com/watch?v=abcdefghij${id}`,
  title,
  durationSeconds: 12 * 60 + 48,
  likes: 0,
  dislikes: 0,
  authorId: 5,
  authorUsername: 'liviat',
  roadmapId: 7,
  position: 2,
  status: 'Pending',
  rejectionReason: null,
  ...overrides,
})

const roadmapVideo = (id: number, position: number, status: RoadmapVideo['status'] = 'Approved'): RoadmapVideo => ({
  id,
  title: `Vídeo ${id}`,
  url: `https://www.youtube.com/watch?v=abcdefghij${id}`,
  durationSeconds: 600,
  position,
  status,
  authorId: 1,
  authorUsername: 'marinaalves',
  rejectionReason: null,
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

const cycles = pendingVideo(11, 'Detecção de ciclos')
const sieve = pendingVideo(12, 'Crivo de Eratóstenes', { authorUsername: 'tkato', roadmapId: null, position: 0 })

const graphs = roadmap(3, 'Grafos', {
  children: [{ id: 7, title: 'Busca em largura e profundidade', isOpenAccess: false, position: 0 }],
})
const dynamicProgramming = roadmap(4, 'Programação dinâmica', { position: 1, videos: [roadmapVideo(40, 0)] })
const search = roadmap(7, 'Busca em largura e profundidade', {
  parentId: 3,
  videos: [roadmapVideo(30, 0), roadmapVideo(31, 1), roadmapVideo(11, 2, 'Pending')],
})

const bannedUploader: VideoBannedUser = { id: 9, username: 'phenrique', bannedWhen: '2026-10-20T15:00:00Z' }

const treeRoutes: FetchRoutes = {
  'GET /api/roadmaps': { status: 200, body: [graphs, dynamicProgramming] },
  'GET /api/roadmaps/7': { status: 200, body: search },
  'GET /api/users/video-bans': { status: 200, body: [] },
}

function renderModeration(pendingSequence: Video[][], routes: FetchRoutes = {}) {
  const pendingResponses = pendingSequence.map((body) => ({ status: 200, body }))
  const fetchResult = mockFetch({ 'GET /api/videos/pending': pendingResponses, ...treeRoutes, ...routes })
  return { ...fetchResult, ...renderWithProviders(<ModerationPage />) }
}

const findCard = async (title: string) =>
  (await screen.findByRole('heading', { level: 2, name: title })).closest<HTMLElement>('li')!

const placementOf = (card: HTMLElement) => within(card).getByRole('group', { name: labels.placementLabel })

test('shows the pending tab with one card per video', async () => {
  renderModeration([[cycles, sieve]])
  expect(screen.getByRole('heading', { level: 1, name: labels.title })).toBeInTheDocument()
  expect(await screen.findByRole('tab', { name: `${labels.pendingTab} 2` })).toHaveAttribute('aria-selected', 'true')
  const card = await findCard(cycles.title)
  expect(card).toHaveClass('ec-card')
  expect(within(card).getByText(ptBR.badges.pending)).toBeInTheDocument()
  expect(within(card).getByText('12:48')).toBeInTheDocument()
  expect(within(card).getByText('@liviat')).toBeInTheDocument()
  const youTube = within(card).getByRole('link', { name: `${labels.openYouTube} ${labels.newTab}` })
  expect(youTube).toHaveAttribute('href', cycles.url)
  expect(youTube).toHaveAttribute('target', '_blank')
  expect(youTube).toHaveAttribute('rel', 'noopener noreferrer')
})

test('shows the suggested roadmap path and the placement defaults', async () => {
  renderModeration([[cycles, sieve]])
  const card = await findCard(cycles.title)
  expect(
    await within(card).findByText(labels.suggestedRoadmap('Grafos › Busca em largura e profundidade')),
  ).toBeInTheDocument()
  const placement = placementOf(card)
  const roadmapSelect = within(placement).getByRole('combobox', { name: labels.roadmapSelectLabel })
  await waitFor(() => expect(roadmapSelect).toHaveValue('7'))
  const positionSelect = within(placement).getByRole('combobox', { name: labels.positionSelectLabel })
  await waitFor(() =>
    expect(
      within(positionSelect)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([labels.position('01'), labels.position('02'), labels.atEnd]),
  )
  expect(positionSelect).toHaveValue('end')

  const sieveCard = await findCard(sieve.title)
  expect(within(sieveCard).getByText(labels.suggestedRoadmap(labels.noSuggestedRoadmap))).toBeInTheDocument()
  const sievePlacement = placementOf(sieveCard)
  expect(within(sievePlacement).getByRole('combobox', { name: labels.roadmapSelectLabel })).toHaveValue('')
  expect(within(sievePlacement).getByRole('combobox', { name: labels.positionSelectLabel })).toBeDisabled()
})

test('approving at the current place sends only the approval', async () => {
  const { calls } = renderModeration([[cycles], []], {
    'POST /api/videos/11/approve': { status: 200, body: { ...cycles, status: 'Approved' } },
  })
  const card = await findCard(cycles.title)
  const approve = within(card).getByRole('button', { name: labels.approve })
  await waitFor(() => expect(approve).toBeEnabled())
  fireEvent.click(approve)
  expect(within(await findToast(ptBR.toasts.videoApproved)).getByText(cycles.title)).toBeInTheDocument()
  await waitFor(() => expect(screen.queryByRole('heading', { name: cycles.title })).not.toBeInTheDocument())
  expect(calls('POST /api/videos/11/approve')).toHaveLength(1)
  expect(calls('PUT /api/videos/11/placement')).toHaveLength(0)
})

test('approving with a new placement places the video, shifts the next ones, then approves', async () => {
  const { calls, fetchMock } = renderModeration([[cycles], []], {
    'GET /api/roadmaps/4': { status: 200, body: dynamicProgramming },
    'PUT /api/videos/11/placement': { status: 200, body: { ...cycles, roadmapId: 4, position: 0 } },
    'PUT /api/videos/40/placement': { status: 200, body: {} },
    'POST /api/videos/11/approve': { status: 200, body: { ...cycles, status: 'Approved' } },
  })
  const placement = placementOf(await findCard(cycles.title))
  const roadmapSelect = within(placement).getByRole('combobox', { name: labels.roadmapSelectLabel })
  await waitFor(() => expect(roadmapSelect).toHaveValue('7'))
  fireEvent.change(roadmapSelect, { target: { value: '4' } })
  const positionSelect = within(placement).getByRole('combobox', { name: labels.positionSelectLabel })
  await within(positionSelect).findByRole('option', { name: labels.position('01') })
  fireEvent.change(positionSelect, { target: { value: '0' } })
  fireEvent.click(screen.getByRole('button', { name: labels.approve }))
  await findToast(ptBR.toasts.videoApproved)
  expect(sentJson(calls('PUT /api/videos/11/placement')[0])).toEqual({ roadmapId: 4, position: 0 })
  expect(sentJson(calls('PUT /api/videos/40/placement')[0])).toEqual({ roadmapId: 4, position: 1 })
  const requestOrder = fetchMock.mock.calls.map(([input, init]) => `${init?.method ?? 'GET'} ${String(input)}`)
  const approvalIndex = requestOrder.indexOf('POST /api/videos/11/approve')
  expect(approvalIndex).toBeGreaterThan(requestOrder.indexOf('PUT /api/videos/11/placement'))
  expect(approvalIndex).toBeGreaterThan(requestOrder.indexOf('PUT /api/videos/40/placement'))
})

test('only approved videos are offered as slots and shifted on approval', async () => {
  const mixed = roadmap(4, 'Programação dinâmica', {
    position: 1,
    videos: [roadmapVideo(40, 0), roadmapVideo(41, 1, 'Pending'), roadmapVideo(42, 2, 'Rejected'), roadmapVideo(43, 3)],
  })
  const { calls } = renderModeration([[cycles], []], {
    'GET /api/roadmaps/4': { status: 200, body: mixed },
    'PUT /api/videos/11/placement': { status: 200, body: {} },
    'PUT /api/videos/40/placement': { status: 200, body: {} },
    'PUT /api/videos/43/placement': { status: 200, body: {} },
    'POST /api/videos/11/approve': { status: 200, body: { ...cycles, status: 'Approved' } },
  })
  const placement = placementOf(await findCard(cycles.title))
  const roadmapSelect = within(placement).getByRole('combobox', { name: labels.roadmapSelectLabel })
  await waitFor(() => expect(roadmapSelect).toHaveValue('7'))
  fireEvent.change(roadmapSelect, { target: { value: '4' } })
  const positionSelect = within(placement).getByRole('combobox', { name: labels.positionSelectLabel })
  await within(positionSelect).findByRole('option', { name: labels.position('02') })
  expect(within(positionSelect).getAllByRole('option').map((option) => option.textContent)).toEqual([
    labels.position('01'),
    labels.position('02'),
    labels.atEnd,
  ])
  fireEvent.change(positionSelect, { target: { value: '0' } })
  fireEvent.click(screen.getByRole('button', { name: labels.approve }))
  await findToast(ptBR.toasts.videoApproved)
  expect(sentJson(calls('PUT /api/videos/11/placement')[0])).toEqual({ roadmapId: 4, position: 0 })
  expect(sentJson(calls('PUT /api/videos/40/placement')[0])).toEqual({ roadmapId: 4, position: 1 })
  expect(sentJson(calls('PUT /api/videos/43/placement')[0])).toEqual({ roadmapId: 4, position: 2 })
  expect(calls('PUT /api/videos/41/placement')).toHaveLength(0)
  expect(calls('PUT /api/videos/42/placement')).toHaveLength(0)
})

test('a target roadmap failure shows an inline error with retry', async () => {
  renderModeration([[cycles]], {
    'GET /api/roadmaps/7': [
      { status: 404, body: { title: 'Not Found', detail: 'Roadmap 7 was not found.' } },
      { status: 200, body: search },
    ],
  })
  const card = await findCard(cycles.title)
  const alert = await within(placementOf(card)).findByRole('alert')
  expect(alert).toHaveTextContent(labels.placementFailed)
  expect(alert).toHaveTextContent('Roadmap 7 was not found.')
  expect(within(card).getByRole('button', { name: labels.approve })).toBeDisabled()
  fireEvent.click(within(alert).getByRole('button', { name: ptBR.states.error.retry }))
  await waitFor(() => expect(within(card).getByRole('button', { name: labels.approve })).toBeEnabled())
  expect(within(placementOf(card)).queryByRole('alert')).not.toBeInTheDocument()
})

test('a partial placement failure refreshes the queue and both roadmaps', async () => {
  const { calls } = renderModeration([[cycles], [cycles]], {
    'GET /api/roadmaps/4': { status: 200, body: dynamicProgramming },
    'PUT /api/videos/11/placement': { status: 200, body: {} },
    'PUT /api/videos/40/placement': { status: 500, body: { title: 'Server error', detail: 'Placement failed.' } },
  })
  const placement = placementOf(await findCard(cycles.title))
  const roadmapSelect = within(placement).getByRole('combobox', { name: labels.roadmapSelectLabel })
  await waitFor(() => expect(roadmapSelect).toHaveValue('7'))
  fireEvent.change(roadmapSelect, { target: { value: '4' } })
  const positionSelect = within(placement).getByRole('combobox', { name: labels.positionSelectLabel })
  await within(positionSelect).findByRole('option', { name: labels.position('01') })
  fireEvent.change(positionSelect, { target: { value: '0' } })
  const roadmap4Gets = calls('GET /api/roadmaps/4').length
  const roadmap7Gets = calls('GET /api/roadmaps/7').length
  fireEvent.click(screen.getByRole('button', { name: labels.approve }))
  expect(await findToast(ptBR.toasts.approveFailed)).toHaveTextContent('Placement failed.')
  expect(calls('POST /api/videos/11/approve')).toHaveLength(0)
  await waitFor(() => expect(calls('GET /api/videos/pending')).toHaveLength(2))
  await waitFor(() => expect(calls('GET /api/roadmaps/4').length).toBeGreaterThan(roadmap4Gets))
  expect(calls('GET /api/roadmaps/7').length).toBeGreaterThan(roadmap7Gets)
})

test('an approval failure shows the API detail in an error toast', async () => {
  renderModeration([[cycles]], {
    'POST /api/videos/11/approve': {
      status: 409,
      body: { title: 'Conflict', detail: 'The video is already Approved.' },
    },
  })
  const approve = within(await findCard(cycles.title)).getByRole('button', { name: labels.approve })
  await waitFor(() => expect(approve).toBeEnabled())
  fireEvent.click(approve)
  const toast = await findToast(ptBR.toasts.approveFailed)
  expect(toast).toHaveTextContent('The video is already Approved.')
})

test('rejecting asks for a reason, sends it trimmed and removes the card', async () => {
  const { calls } = renderModeration([[cycles, sieve], [sieve]], {
    'POST /api/videos/11/reject': { status: 200, body: { ...cycles, status: 'Rejected' } },
  })
  const card = await findCard(cycles.title)
  fireEvent.click(within(card).getByRole('button', { name: labels.reject }))
  const dialog = screen.getByRole('dialog', { name: rejectLabels.title(cycles.title) })
  const reason = within(dialog).getByRole('textbox', { name: rejectLabels.reasonLabel })
  fireEvent.click(within(dialog).getByRole('button', { name: rejectLabels.confirm }))
  expect(await within(dialog).findByText(rejectLabels.validation.required)).toBeInTheDocument()
  expect(calls('POST /api/videos/11/reject')).toHaveLength(0)
  fireEvent.change(reason, { target: { value: '  Áudio inaudível.  ' } })
  fireEvent.click(within(dialog).getByRole('button', { name: rejectLabels.confirm }))
  await findToast(ptBR.toasts.videoRejected)
  expect(sentJson(calls('POST /api/videos/11/reject')[0])).toEqual({ reason: 'Áudio inaudível.' })
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  await waitFor(() => expect(screen.queryByRole('heading', { name: cycles.title })).not.toBeInTheDocument())
  expect(screen.getByRole('heading', { name: sieve.title })).toBeInTheDocument()
  expect(screen.getByRole('tab', { name: `${labels.pendingTab} 1` })).toBeInTheDocument()
})

test('an empty queue shows the empty state', async () => {
  renderModeration([[]])
  expect(await screen.findByRole('heading', { name: labels.empty.title })).toBeInTheDocument()
  expect(screen.getByRole('tab', { name: `${labels.pendingTab} 0` })).toBeInTheDocument()
})

test('a user is kept out by the admin guard', async () => {
  const user: Me = { id: 1, username: 'marinaalves', email: 'marina@example.com', role: 'user', githubName: null }
  mockFetch({ 'GET /api/auth/me': { status: 200, body: user } })
  renderWithProviders(
    <RequireSession roles={['admin']}>
      <ModerationPage />
    </RequireSession>,
  )
  expect(await screen.findByRole('heading', { name: ptBR.states.forbidden.title })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { level: 1, name: labels.title })).not.toBeInTheDocument()
})

const openUsersTab = async (count: number) => {
  const tab = await screen.findByRole('tab', { name: `${labels.usersTab} ${count}` })
  fireEvent.mouseDown(tab)
  await waitFor(() => expect(tab).toHaveAttribute('aria-selected', 'true'))
  return screen.getByRole('tabpanel')
}

test('banning an author confirms first, sends the ban and refreshes the banned list', async () => {
  const { calls } = renderModeration([[cycles, sieve]], {
    'GET /api/users/video-bans': [
      { status: 200, body: [] },
      { status: 200, body: [{ id: 5, username: 'liviat', bannedWhen: '2026-11-11T12:00:00Z' }] },
    ],
    'PUT /api/users/5/video-ban': { status: 204 },
  })
  const card = await findCard(cycles.title)
  await screen.findByRole('tab', { name: `${labels.usersTab} 0` })
  fireEvent.click(within(card).getByRole('button', { name: labels.banUploader('liviat') }))
  const dialog = screen.getByRole('dialog', { name: banLabels.title('liviat') })
  expect(within(dialog).getByText(banLabels.text)).toBeInTheDocument()
  expect(calls('PUT /api/users/5/video-ban')).toHaveLength(0)
  fireEvent.click(within(dialog).getByRole('button', { name: banLabels.confirm }))
  expect(within(await findToast(ptBR.toasts.uploaderBanned)).getByText('@liviat')).toBeInTheDocument()
  expect(calls('PUT /api/users/5/video-ban')).toHaveLength(1)
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(await screen.findByRole('tab', { name: `${labels.usersTab} 1` })).toBeInTheDocument()
  await waitFor(() =>
    expect(within(card).queryByRole('button', { name: labels.banUploader('liviat') })).not.toBeInTheDocument(),
  )
  expect(screen.getByRole('heading', { name: cycles.title })).toBeInTheDocument()
})

test('a ban failure stays inline in the dialog', async () => {
  renderModeration([[cycles]], {
    'PUT /api/users/5/video-ban': { status: 404, body: { title: 'Not Found', detail: 'User 5 was not found.' } },
  })
  const card = await findCard(cycles.title)
  fireEvent.click(within(card).getByRole('button', { name: labels.banUploader('liviat') }))
  const dialog = screen.getByRole('dialog', { name: banLabels.title('liviat') })
  fireEvent.click(within(dialog).getByRole('button', { name: banLabels.confirm }))
  expect(await within(dialog).findByText('User 5 was not found.')).toBeInTheDocument()
})

test('a video without a known author has no ban action', async () => {
  renderModeration([[pendingVideo(13, 'Sem autor', { authorId: null, authorUsername: null })]])
  const card = await findCard('Sem autor')
  expect(within(card).queryByRole('button', { name: /Banir envios/ })).not.toBeInTheDocument()
})

test('the users tab lists banned authors with their ban date', async () => {
  renderModeration([[cycles]], { 'GET /api/users/video-bans': { status: 200, body: [bannedUploader] } })
  const panel = await openUsersTab(1)
  expect(within(panel).getByRole('heading', { level: 2, name: labels.bannedTitle })).toBeInTheDocument()
  const name = within(panel).getByRole('link', { name: '@phenrique' })
  expect(name).toHaveAttribute('href', '/perfil/9')
  expect(name).toHaveClass('ec-li__title', 'app-card-link')
  const row = name.closest<HTMLElement>('li')!
  expect(row).toHaveClass('ec-li')
  expect(within(row).getByText('PH')).toHaveClass('ec-avatar')
  expect(within(row).getByText(labels.bannedSince('20/10/2026'))).toBeInTheDocument()
  expect(within(row).getByText(ptBR.badges.banned)).toHaveClass('ec-badge', 'ec-b-danger')
  expect(within(row).getByRole('button', { name: labels.unbanUser('phenrique') })).toHaveClass('ec-btn--secondary')
})

test('unbanning sends the request and removes the row', async () => {
  const { calls } = renderModeration([[cycles]], {
    'GET /api/users/video-bans': [
      { status: 200, body: [bannedUploader] },
      { status: 200, body: [] },
    ],
    'DELETE /api/users/9/video-ban': { status: 204 },
  })
  const panel = await openUsersTab(1)
  fireEvent.click(within(panel).getByRole('button', { name: labels.unbanUser('phenrique') }))
  expect(within(await findToast(ptBR.toasts.uploaderUnbanned)).getByText('@phenrique')).toBeInTheDocument()
  expect(calls('DELETE /api/users/9/video-ban')).toHaveLength(1)
  expect(await within(panel).findByRole('heading', { name: labels.noBans.title })).toBeInTheDocument()
  expect(screen.getByRole('tab', { name: `${labels.usersTab} 0` })).toBeInTheDocument()
})

test('an unban failure shows the API detail in an error toast', async () => {
  renderModeration([[cycles]], {
    'GET /api/users/video-bans': { status: 200, body: [bannedUploader] },
    'DELETE /api/users/9/video-ban': { status: 404, body: { title: 'Not Found', detail: 'User 9 was not found.' } },
  })
  const panel = await openUsersTab(1)
  fireEvent.click(within(panel).getByRole('button', { name: labels.unbanUser('phenrique') }))
  expect(await findToast(ptBR.toasts.unbanFailed)).toHaveTextContent('User 9 was not found.')
})

test('a banned list failure shows the error state in the users tab', async () => {
  renderModeration([[cycles]], { 'GET /api/users/video-bans': { status: 500, body: { title: 'Server error' } } })
  await findCard(cycles.title)
  const tab = await screen.findByRole('tab', { name: labels.usersTab })
  fireEvent.mouseDown(tab)
  expect(await screen.findByRole('heading', { name: ptBR.states.error.title })).toBeInTheDocument()
})
