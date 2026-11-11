import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import type { Me, Question, Roadmap, RoadmapVideo, UserProfile, Video } from '@/api/types'
import { ptBR } from '@/i18n/pt-BR'
import { VideoPage } from '@/pages/VideoPage'
import { mockFetch, type FetchRoutes } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { findToast } from '@/test/toasts'

const labels = ptBR.video
const marina: Me = { id: 1, username: 'marinaalves', email: 'marina@example.com', role: 'user', githubName: null }
const admin: Me = { id: 50, username: 'prof', email: 'prof@example.com', role: 'admin', githubName: null }
const notFound = { status: 404, body: { title: 'Not Found', detail: 'Video not found.' } }

const video = (id: number, overrides: Partial<Video> = {}): Video => ({
  id,
  url: `https://www.youtube.com/watch?v=abcdefghij${id % 10}`,
  title: `Vídeo ${id}`,
  durationSeconds: 18 * 60 + 42,
  likes: 48,
  dislikes: 2,
  authorId: 2,
  authorUsername: 'rafasouza',
  roadmapId: 9,
  position: 0,
  status: 'Approved',
  rejectionReason: null,
  ...overrides,
})

const roadmapVideo = ({ id, title, url, durationSeconds, position, status }: Video): RoadmapVideo => ({
  id,
  title,
  url,
  durationSeconds,
  position,
  status,
  authorId: 2,
  authorUsername: 'rafasouza',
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

const first = video(10)
const middle = video(11, { title: 'BFS: ideia e implementação' })
const last = video(12)
const graphs = roadmap(3, 'Grafos')
const search = roadmap(7, 'Busca em largura e profundidade', { parentId: 3 })
const bfs = roadmap(9, 'BFS', { parentId: 7, videos: [first, middle, last].map(roadmapVideo) })

const question = (id: number, title: string, overrides: Partial<Question> = {}): Question => ({
  id,
  title,
  isExternal: false,
  questionPath: 'statements/maze.pdf',
  solutionPath: null,
  authorId: 1,
  authorUsername: 'marinaalves',
  videoSolutionId: null,
  likes: 0,
  dislikes: 0,
  ...overrides,
})

const linkedQuestions = [
  question(1, 'Labirinto do Calouro'),
  question(2, 'Ilhas no mapa', { isExternal: true, questionPath: 'https://codeforces.com/problemset/problem/1365/D' }),
  question(3, 'Menor número de saltos', { isExternal: true, questionPath: 'https://atcoder.jp/contests/abc151' }),
]

const profile: UserProfile = {
  id: 1,
  username: 'marinaalves',
  creationDate: '2026-01-01T00:00:00Z',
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
  solved: [{ id: 1, title: 'Labirinto do Calouro' }],
  tried: [{ id: 2, title: 'Ilhas no mapa', lastVerdict: 'WrongAnswer' }],
}

const roadmapRoutes: FetchRoutes = {
  'GET /api/roadmaps/9': { status: 200, body: bfs },
  'GET /api/roadmaps/7': { status: 200, body: search },
  'GET /api/roadmaps/3': { status: 200, body: graphs },
}

const videoRoutes = (shown: Video, questions: Question[] = []): FetchRoutes => ({
  [`GET /api/videos/${shown.id}`]: { status: 200, body: shown },
  [`GET /api/videos/${shown.id}/questions`]: { status: 200, body: questions },
  [`GET /api/videos/${shown.id}/comments`]: { status: 200, body: [] },
})

function Location() {
  const location = useLocation()
  return <p data-testid="location">{location.pathname}</p>
}

function renderVideo(session: Me, path: string, routes: FetchRoutes) {
  const profileRoute: FetchRoutes = session.role === 'user' ? { 'GET /api/users/me': { status: 200, body: profile } } : {}
  const fetchResult = mockFetch({ 'GET /api/auth/me': { status: 200, body: session }, ...profileRoute, ...routes })
  return {
    ...fetchResult,
    ...renderWithProviders(
      <>
        <Routes>
          <Route path="/videos/:id" element={<VideoPage />} />
          <Route path="/trilhas/:id" element={<p>roadmap page</p>} />
        </Routes>
        <Location />
      </>,
      { initialEntries: [path] },
    ),
  }
}

test('crumbs end in the roadmap and the video, with one h1, duration and author', async () => {
  renderVideo(marina, '/videos/11', { ...videoRoutes(middle), ...roadmapRoutes })

  const crumbs = await screen.findByRole('navigation', { name: ptBR.breadcrumbs.label })
  await within(crumbs).findByRole('link', { name: graphs.title })
  expect(within(crumbs).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
    '/trilhas',
    '/trilhas/3',
    '/trilhas/7',
    '/trilhas/9',
  ])
  expect(within(crumbs).getByText(middle.title)).toHaveAttribute('aria-current', 'page')
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(screen.getByRole('heading', { level: 1 })).toHaveClass('app-video-title')
  expect(screen.getByTitle(middle.title)).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/abcdefghij1')
  expect(screen.getByText('18:42')).toBeInTheDocument()
  expect(screen.getByText(labels.author('rafasouza'))).toBeInTheDocument()
  expect(screen.getByRole('link', { name: labels.uploadVideo })).toHaveAttribute('href', '/trilhas/enviar?trilha=9')
})

test('a middle video shows its position and links to both neighbours', async () => {
  renderVideo(marina, '/videos/11', { ...videoRoutes(middle), ...roadmapRoutes })

  expect(await screen.findByText(labels.position('02', '03'))).toBeInTheDocument()
  expect(screen.getByRole('link', { name: labels.previous })).toHaveAttribute('href', '/videos/10')
  expect(screen.getByRole('link', { name: labels.next })).toHaveAttribute('href', '/videos/12')
})

test('the first and last videos disable the missing neighbour', async () => {
  const { unmount } = renderVideo(marina, '/videos/10', { ...videoRoutes(first), ...roadmapRoutes })
  expect(await screen.findByText(labels.position('01', '03'))).toBeInTheDocument()
  expect(screen.getByRole('button', { name: labels.previous })).toBeDisabled()
  expect(screen.getByRole('link', { name: labels.next })).toHaveAttribute('href', '/videos/11')
  unmount()

  renderVideo(marina, '/videos/12', { ...videoRoutes(last), ...roadmapRoutes })
  expect(await screen.findByText(labels.position('03', '03'))).toBeInTheDocument()
  expect(screen.getByRole('link', { name: labels.previous })).toHaveAttribute('href', '/videos/11')
  expect(screen.getByRole('button', { name: labels.next })).toBeDisabled()
})

test('liking writes the returned counts and pressed state', async () => {
  const { calls } = renderVideo(marina, '/videos/11', {
    ...videoRoutes(middle),
    ...roadmapRoutes,
    'POST /api/videos/11/like': { status: 200, body: { likes: 49, dislikes: 2, liked: true, disliked: false } },
  })

  const like = await screen.findByRole('button', { name: ptBR.reactions.like(48) })
  expect(like).toHaveAttribute('aria-pressed', 'false')
  fireEvent.click(like)

  const liked = await screen.findByRole('button', { name: ptBR.reactions.like(49) })
  expect(liked).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('button', { name: ptBR.reactions.dislike(2) })).toHaveAttribute('aria-pressed', 'false')
  expect(calls('POST /api/videos/11/like')).toHaveLength(1)
})

test('linked questions show origin and the user status', async () => {
  renderVideo(marina, '/videos/11', { ...videoRoutes(middle, linkedQuestions), ...roadmapRoutes })

  const heading = await screen.findByRole('heading', { level: 2, name: labels.linkedQuestionsTitle })
  const section = heading.closest('section') as HTMLElement
  const rows = await within(section).findAllByRole('link')
  expect(rows.map((row) => row.getAttribute('href'))).toEqual(['/questoes/1', '/questoes/2', '/questoes/3'])
  expect(within(rows[0]).getByText(ptBR.badges.authored)).toBeInTheDocument()
  expect(await within(rows[0]).findByText('AC')).toBeInTheDocument()
  expect(within(rows[1]).getByText('codeforces.com')).toBeInTheDocument()
  expect(within(rows[1]).getByText('WA')).toBeInTheDocument()
  expect(within(rows[2]).getByText('atcoder.jp')).toBeInTheDocument()
  expect(within(rows[2]).getByText(labels.untried)).toBeInTheDocument()
})

test('an admin gets read-only reactions and no question status nor profile request', async () => {
  const { calls } = renderVideo(admin, '/videos/11', { ...videoRoutes(middle, linkedQuestions), ...roadmapRoutes })

  const heading = await screen.findByRole('heading', { level: 2, name: labels.linkedQuestionsTitle })
  const rows = await within(heading.closest('section') as HTMLElement).findAllByRole('link')
  expect(rows).toHaveLength(3)
  expect(screen.queryByRole('button', { name: ptBR.reactions.like(48) })).toBeNull()
  expect(screen.getByRole('group', { name: ptBR.reactions.label })).toHaveTextContent('48')
  expect(within(rows[0]).queryByText('AC')).toBeNull()
  expect(within(rows[2]).queryByText(labels.untried)).toBeNull()
  expect(calls('GET /api/users/me')).toHaveLength(0)
})

test('the author sees the pending badge and a rejected video shows its reason', async () => {
  const pending = video(11, { status: 'Pending', authorId: 1, authorUsername: 'marinaalves' })
  const { unmount } = renderVideo(marina, '/videos/11', { ...videoRoutes(pending), ...roadmapRoutes })
  expect(await screen.findByText(ptBR.badges.pending)).toHaveClass('ec-b-warning')
  expect(screen.getByText(ptBR.roadmaps.pendingCaption)).toBeInTheDocument()
  unmount()

  const rejected = video(11, { status: 'Rejected', rejectionReason: 'áudio inaudível' })
  renderVideo(marina, '/videos/11', { ...videoRoutes(rejected), ...roadmapRoutes })
  expect(await screen.findByText(ptBR.badges.rejected)).toHaveClass('ec-b-danger')
  expect(screen.getByText(ptBR.roadmaps.rejectionCaption('áudio inaudível'))).toBeInTheDocument()
})

test('a video without author name uses the generic label', async () => {
  renderVideo(marina, '/videos/11', { ...videoRoutes(video(11, { authorUsername: null })), ...roadmapRoutes })
  expect(await screen.findByText(labels.unknownAuthor)).toBeInTheDocument()
})

test('a 404 shows the not found state', async () => {
  renderVideo(marina, '/videos/99', { 'GET /api/videos/99': notFound })
  expect(await screen.findByRole('heading', { name: ptBR.states.notFound.title })).toBeInTheDocument()
})

test('an invalid id shows the not found state without requesting the video', async () => {
  const { calls } = renderVideo(marina, '/videos/abc', {})
  expect(await screen.findByRole('heading', { name: ptBR.states.notFound.title })).toBeInTheDocument()
  await waitFor(() => expect(calls('GET /api/videos/0')).toHaveLength(0))
})

test('the comment thread is mounted under the video actions', async () => {
  renderVideo(marina, '/videos/11', { ...videoRoutes(middle), ...roadmapRoutes })

  const heading = await screen.findByRole('heading', { level: 2, name: `${ptBR.comments.title} 0` })
  const section = heading.closest('section')
  expect(section).toHaveClass('ec-section')
  expect(section?.closest('aside')).toBeNull()
  expect(within(section as HTMLElement).getByRole('textbox', { name: ptBR.comments.newLabel })).toBeInTheDocument()
})

test('only the author or an admin gets Editar and Remover', async () => {
  const authored = video(11, { authorId: 1, authorUsername: 'marinaalves' })
  const { unmount } = renderVideo(marina, '/videos/11', { ...videoRoutes(authored), ...roadmapRoutes })
  const edit = await screen.findByRole('link', { name: ptBR.authorActions.edit })
  expect(edit).toHaveAttribute('href', '/videos/11/editar')
  expect(edit).toHaveClass('ec-btn--secondary', 'ec-btn--sm')
  expect(screen.getByRole('button', { name: ptBR.authorActions.remove })).toHaveClass('ec-btn--danger-quiet', 'ec-btn--sm')
  unmount()

  const adminView = renderVideo(admin, '/videos/11', { ...videoRoutes(middle), ...roadmapRoutes })
  expect(await screen.findByRole('link', { name: ptBR.authorActions.edit })).toBeInTheDocument()
  adminView.unmount()

  renderVideo(marina, '/videos/11', { ...videoRoutes(middle), ...roadmapRoutes })
  expect(await screen.findByRole('link', { name: labels.uploadVideo })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: ptBR.authorActions.edit })).toBeNull()
  expect(screen.queryByRole('button', { name: ptBR.authorActions.remove })).toBeNull()
})

test('removing confirms, sends DELETE, toasts and opens the roadmap', async () => {
  const authored = video(11, { title: 'BFS: ideia e implementação', authorId: 1, authorUsername: 'marinaalves' })
  const { calls } = renderVideo(marina, '/videos/11', {
    ...videoRoutes(authored),
    ...roadmapRoutes,
    'DELETE /api/videos/11': { status: 204 },
  })

  fireEvent.click(await screen.findByRole('button', { name: ptBR.authorActions.remove }))
  const dialog = await screen.findByRole('dialog', { name: ptBR.dialogs.removeVideo.title(authored.title) })
  expect(within(dialog).getByText(ptBR.dialogs.removeVideo.text)).toBeInTheDocument()
  expect(calls('DELETE /api/videos/11')).toHaveLength(0)
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.removeVideo.confirm }))

  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/trilhas/9'))
  expect(calls('DELETE /api/videos/11')).toHaveLength(1)
  expect(await findToast(ptBR.toasts.videoRemoved)).toHaveTextContent(authored.title)
  expect(screen.getByText('roadmap page')).toBeInTheDocument()
})

test('a failed removal stays inline in the dialog', async () => {
  const authored = video(11, { authorId: 1 })
  renderVideo(marina, '/videos/11', {
    ...videoRoutes(authored),
    ...roadmapRoutes,
    'DELETE /api/videos/11': {
      status: 403,
      body: { title: 'Forbidden', detail: 'Only the author or an admin can modify this video.' },
    },
  })

  fireEvent.click(await screen.findByRole('button', { name: ptBR.authorActions.remove }))
  const dialog = await screen.findByRole('dialog')
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.removeVideo.confirm }))
  expect(await within(dialog).findByText('Only the author or an admin can modify this video.')).toBeInTheDocument()
  expect(screen.getByTestId('location')).toHaveTextContent('/videos/11')
})
