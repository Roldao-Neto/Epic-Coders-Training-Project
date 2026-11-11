import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import type { Me, Metric, Question, UserProfile, Video } from '@/api/types'
import { ptBR } from '@/i18n/pt-BR'
import { QuestionDetailPage } from '@/pages/QuestionDetailPage'
import { mockFetch, sentJson, type FetchRoutes } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { findToast } from '@/test/toasts'

const labels = ptBR.questionDetail
const marina: Me = { id: 1, username: 'marinaalves', email: 'marina@example.com', role: 'user', githubName: null }
const rafa: Me = { id: 2, username: 'rafasouza', email: 'rafa@example.com', role: 'user', githubName: null }
const admin: Me = { id: 50, username: 'prof', email: 'prof@example.com', role: 'admin', githubName: null }

const question = (overrides: Partial<Question> = {}): Question => ({
  id: 42,
  title: 'Soma de subconjuntos',
  isExternal: false,
  questionPath: '/problemas/soma-subconjuntos.pdf',
  solutionPath: '/solucoes/soma-subconjuntos.cpp',
  authorId: 1,
  authorUsername: 'marinaalves',
  videoSolutionId: null,
  likes: 34,
  dislikes: 3,
  ...overrides,
})

const external = question({
  isExternal: true,
  questionPath: 'https://codeforces.com/problemset/problem/1365/D',
  solutionPath: 'https://codeforces.com/blog/entry/78202',
  authorId: 2,
  authorUsername: 'rafasouza',
})

const noMetrics: Metric = {
  attempts: 0,
  accepted: 0,
  wrongAnswer: 0,
  timeLimit: 0,
  memoryLimit: 0,
  runtimeError: 0,
  compilationError: 0,
  idlenessLimitExceeded: 0,
  securityViolation: 0,
}

const metrics: Metric = { ...noMetrics, attempts: 4, accepted: 1, wrongAnswer: 3 }

const profile = (overrides: Partial<UserProfile> = {}): UserProfile => ({
  id: 1,
  username: 'marinaalves',
  creationDate: '2026-01-01T00:00:00Z',
  teamId: null,
  isBannedFromVideos: false,
  metrics: noMetrics,
  solved: [],
  tried: [],
  ...overrides,
})

const solutionVideo: Video = {
  id: 7,
  url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  title: 'Soma de subconjuntos: bitmask',
  durationSeconds: 600,
  likes: 0,
  dislikes: 0,
  authorId: 2,
  authorUsername: 'rafasouza',
  roadmapId: 9,
  position: 0,
  status: 'Approved',
  rejectionReason: null,
}

const newTabName = (text: string) => new RegExp(`^${text}\\s*\\(abre em nova aba\\)$`)

const statusLine = (card: HTMLElement) => within(card).getByText(labels.statusLabel).parentElement as HTMLElement

const questionRoutes = (shown: Question, shownMetrics: Metric = metrics): FetchRoutes => ({
  [`GET /api/questions/${shown.id}`]: { status: 200, body: shown },
  [`GET /api/questions/${shown.id}/metrics`]: { status: 200, body: shownMetrics },
})

function Location() {
  const location = useLocation()
  return <p data-testid="location">{location.pathname}</p>
}

function renderQuestion(session: Me, routes: FetchRoutes, path = '/questoes/42') {
  const profileRoute: FetchRoutes =
    session.role === 'user' && !routes['GET /api/users/me']
      ? { 'GET /api/users/me': { status: 200, body: profile() } }
      : {}
  const fetchResult = mockFetch({ 'GET /api/auth/me': { status: 200, body: session }, ...profileRoute, ...routes })
  return {
    ...fetchResult,
    ...renderWithProviders(
      <>
        <Routes>
          <Route path="/questoes/:id" element={<QuestionDetailPage />} />
          <Route path="/questoes" element={<p>questions page</p>} />
        </Routes>
        <Location />
      </>,
      { initialEntries: [path] },
    ),
  }
}

test('an external question opens its statement in a new tab and links the material', async () => {
  renderQuestion(marina, questionRoutes(external))

  expect(await screen.findByRole('heading', { level: 1, name: external.title })).toBeInTheDocument()
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  const crumbs = screen.getByRole('navigation', { name: ptBR.breadcrumbs.label })
  expect(within(crumbs).getByRole('link', { name: ptBR.nav.questions })).toHaveAttribute('href', '/questoes')
  expect(within(crumbs).getByText(external.title)).toHaveAttribute('aria-current', 'page')

  const open = screen.getByRole('link', { name: newTabName(labels.openStatement) })
  expect(open).toHaveClass('ec-btn--primary')
  expect(open).toHaveAttribute('href', external.questionPath)
  expect(open).toHaveAttribute('target', '_blank')
  expect(open).toHaveAttribute('rel', 'noopener noreferrer')
  expect(open).toHaveAccessibleDescription(labels.newTabNote)

  const statement = screen.getByRole('link', { name: newTabName(labels.statement) })
  expect(statement).toHaveAttribute('href', external.questionPath)
  expect(statement).toHaveAttribute('rel', 'noopener noreferrer')
  const solution = screen.getByRole('link', { name: newTabName(labels.solution) })
  expect(solution).toHaveAttribute('href', external.solutionPath)
  expect(solution).toHaveAttribute('target', '_blank')
  expect(screen.getByText(ptBR.badges.recommended)).toBeInTheDocument()
})

test('an internal question shows its paths as text, without links or the new tab note', async () => {
  renderQuestion(marina, questionRoutes(question()))

  expect(await screen.findByText(labels.meta(42, '/problemas/soma-subconjuntos.pdf'))).toBeInTheDocument()
  expect(screen.getByText('/problemas/soma-subconjuntos.pdf')).toHaveClass('ec-mono')
  expect(screen.getByText('/solucoes/soma-subconjuntos.cpp')).toHaveClass('ec-mono')
  expect(screen.queryByRole('link', { name: new RegExp(labels.openStatement) })).toBeNull()
  expect(screen.queryByRole('link', { name: new RegExp(labels.statement) })).toBeNull()
  expect(screen.queryByText(labels.newTabNote)).toBeNull()
  expect(screen.getByText(ptBR.badges.authored)).toBeInTheDocument()
})

test('an external path that is not http(s) is never linked', async () => {
  renderQuestion(marina, questionRoutes(question({ isExternal: true, questionPath: 'javascript:alert(1)', solutionPath: null })))

  expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: new RegExp(labels.openStatement) })).toBeNull()
  expect(screen.queryByRole('link', { name: new RegExp(labels.statement) })).toBeNull()
})

test('the attempt card shows the status and the submit waits for a verdict', async () => {
  renderQuestion(marina, {
    ...questionRoutes(question()),
    'GET /api/users/me': { status: 200, body: profile({ tried: [{ id: 42, title: 'Soma de subconjuntos', lastVerdict: 'TimeLimit' }] }) },
  })

  const card = await screen.findByRole('form', { name: labels.attemptTitle })
  await waitFor(() => expect(statusLine(card)).toHaveTextContent('TLE'))
  const submit = within(card).getByRole('button', { name: labels.submitAttempt })
  expect(submit).toBeDisabled()
  fireEvent.click(within(card).getByRole('radio', { name: 'WA — Wrong Answer' }))
  expect(submit).toBeEnabled()
})

test('an untried question says so', async () => {
  renderQuestion(marina, questionRoutes(question()))

  const card = await screen.findByRole('form', { name: labels.attemptTitle })
  await waitFor(() => expect(statusLine(card)).toHaveTextContent(labels.untried))
})

test('recording an attempt sends the verdict, toasts and refreshes status and metrics', async () => {
  const { calls } = renderQuestion(marina, {
    ...questionRoutes(question()),
    'GET /api/questions/42/metrics': [
      { status: 200, body: noMetrics },
      { status: 200, body: { ...noMetrics, attempts: 1, wrongAnswer: 1 } },
    ],
    'GET /api/users/me': [
      { status: 200, body: profile() },
      { status: 200, body: profile({ tried: [{ id: 42, title: 'Soma de subconjuntos', lastVerdict: 'WrongAnswer' }] }) },
    ],
    'POST /api/questions/42/attempts': { status: 200, body: { solved: false, tried: true } },
  })

  const card = await screen.findByRole('form', { name: labels.attemptTitle })
  const wrongAnswer = within(card).getByRole('radio', { name: 'WA — Wrong Answer' })
  fireEvent.click(wrongAnswer)
  fireEvent.click(within(card).getByRole('button', { name: labels.submitAttempt }))

  expect(await findToast(ptBR.toasts.attemptRecorded)).toHaveTextContent(labels.attemptMessage('WA', 'Soma de subconjuntos'))
  expect(sentJson(calls('POST /api/questions/42/attempts')[0])).toEqual({ verdict: 'WrongAnswer' })
  await waitFor(() => expect(statusLine(card)).toHaveTextContent('WA'))
  await waitFor(() => expect(screen.getByText(ptBR.metrics.attemptsCount(1))).toBeInTheDocument())
  expect(wrongAnswer).not.toBeChecked()
  expect(within(card).getByRole('button', { name: labels.submitAttempt })).toBeDisabled()
})

test('a failed attempt shows an error toast with the API detail', async () => {
  renderQuestion(marina, {
    ...questionRoutes(question()),
    'POST /api/questions/42/attempts': { status: 404, body: { title: 'Not Found', detail: 'Question not found.' } },
  })

  const card = await screen.findByRole('form', { name: labels.attemptTitle })
  fireEvent.click(within(card).getByRole('radio', { name: 'AC — Accepted' }))
  fireEvent.click(within(card).getByRole('button', { name: labels.submitAttempt }))
  expect(await findToast(ptBR.toasts.attemptFailed)).toHaveTextContent('Question not found.')
})

test('an admin gets no attempt card, no profile request and read-only reactions', async () => {
  const { calls } = renderQuestion(admin, questionRoutes(question()))

  expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
  expect(screen.queryByRole('form', { name: labels.attemptTitle })).toBeNull()
  expect(calls('GET /api/users/me')).toHaveLength(0)
  const reactions = screen.getByRole('group', { name: ptBR.reactions.label })
  expect(within(reactions).queryAllByRole('button')).toHaveLength(0)
  expect(reactions).toHaveTextContent('34')
})

test('liking a question writes the returned counts and pressed state', async () => {
  renderQuestion(rafa, {
    ...questionRoutes(question()),
    'POST /api/questions/42/like': { status: 200, body: { likes: 35, dislikes: 3, liked: true, disliked: false } },
  })

  fireEvent.click(await screen.findByRole('button', { name: ptBR.reactions.like(34) }))
  const liked = await screen.findByRole('button', { name: ptBR.reactions.like(35) })
  expect(liked).toHaveAttribute('aria-pressed', 'true')
})

test('only the author or an admin gets Editar and Remover', async () => {
  const authorView = renderQuestion(marina, questionRoutes(question()))
  const edit = await screen.findByRole('link', { name: ptBR.authorActions.edit })
  expect(edit).toHaveAttribute('href', '/questoes/42/editar')
  expect(screen.getByRole('button', { name: ptBR.authorActions.remove })).toHaveClass('ec-btn--danger-quiet')
  authorView.unmount()

  const adminView = renderQuestion(admin, questionRoutes(question()))
  expect(await screen.findByRole('link', { name: ptBR.authorActions.edit })).toBeInTheDocument()
  adminView.unmount()

  renderQuestion(rafa, questionRoutes(question()))
  expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: ptBR.authorActions.edit })).toBeNull()
  expect(screen.queryByRole('button', { name: ptBR.authorActions.remove })).toBeNull()
})

test('removing confirms, sends DELETE, toasts and opens the question bank', async () => {
  const { calls } = renderQuestion(marina, {
    ...questionRoutes(question()),
    'DELETE /api/questions/42': { status: 204 },
  })

  fireEvent.click(await screen.findByRole('button', { name: ptBR.authorActions.remove }))
  const dialog = await screen.findByRole('dialog', { name: ptBR.dialogs.removeQuestion.title('Soma de subconjuntos') })
  expect(within(dialog).getByText(ptBR.dialogs.removeQuestion.text)).toBeInTheDocument()
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.removeQuestion.confirm }))

  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/questoes$/))
  expect(calls('DELETE /api/questions/42')).toHaveLength(1)
  expect(await findToast(ptBR.toasts.questionRemoved)).toHaveTextContent('Soma de subconjuntos')
  expect(screen.getByText('questions page')).toBeInTheDocument()
})

test('a linked video solution embeds its player and links to the video page', async () => {
  renderQuestion(marina, {
    ...questionRoutes(question({ videoSolutionId: 7 })),
    'GET /api/videos/7': { status: 200, body: solutionVideo },
  })

  expect(await screen.findByRole('heading', { level: 2, name: labels.videoSolutionTitle })).toBeInTheDocument()
  expect(await screen.findByTitle(solutionVideo.title)).toHaveAttribute(
    'src',
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
  )
  expect(screen.getByRole('link', { name: labels.openVideoPage })).toHaveAttribute('href', '/videos/7')
  expect(screen.getByText(ptBR.badges.videoSolution, { selector: '.ec-badge' })).toBeInTheDocument()
})

test('without a video solution the section is absent', async () => {
  renderQuestion(marina, questionRoutes(question()))

  expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: labels.videoSolutionTitle })).toBeNull()
})

test('the metrics chart lists every verdict with counts', async () => {
  renderQuestion(marina, questionRoutes(question()))

  const chart = (await screen.findByText(labels.metricsTitle)).closest('figure') as HTMLElement
  expect(within(chart).getByText(ptBR.metrics.attemptsCount(4))).toBeInTheDocument()
  const rows = within(chart).getAllByRole('listitem')
  expect(rows).toHaveLength(8)
  expect(rows[0]).toHaveAccessibleName(ptBR.metrics.rowLabel('AC', 1, 25))
  expect(rows[1]).toHaveAccessibleName(ptBR.metrics.rowLabel('WA', 3, 75))
})

test('a 404 shows the not found state', async () => {
  renderQuestion(marina, {
    'GET /api/questions/42': { status: 404, body: { title: 'Not Found', detail: 'Question not found.' } },
  })

  expect(await screen.findByRole('heading', { name: ptBR.states.notFound.title })).toBeInTheDocument()
})

test('an invalid id shows the not found state without requesting the question', async () => {
  const { calls } = renderQuestion(marina, {}, '/questoes/abc')

  expect(await screen.findByRole('heading', { name: ptBR.states.notFound.title })).toBeInTheDocument()
  expect(calls('GET /api/questions/abc')).toHaveLength(0)
})
