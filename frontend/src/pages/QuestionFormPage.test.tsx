import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import type { Me, Question, Video } from '@/api/types'
import { ptBR } from '@/i18n/pt-BR'
import { QuestionFormPage } from '@/pages/QuestionFormPage'
import { mockFetch, sentJson, type FetchRoutes } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { findToast } from '@/test/toasts'

const labels = ptBR.questionForm
const messages = labels.validation
const marina: Me = { id: 1, username: 'marinaalves', email: 'marina@example.com', role: 'user', githubName: null }
const other: Me = { id: 3, username: 'jpedro', email: 'joao@example.com', role: 'user', githubName: null }
const admin: Me = { id: 50, username: 'prof', email: 'prof@example.com', role: 'admin', githubName: null }

const video = (id: number, title: string, overrides: Partial<Video> = {}): Video => ({
  id,
  url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  title,
  durationSeconds: 600,
  likes: 0,
  dislikes: 0,
  authorId: 1,
  authorUsername: 'marinaalves',
  roadmapId: 9,
  position: 0,
  status: 'Approved',
  rejectionReason: null,
  ...overrides,
})

const videos = [
  video(11, 'Soma de subconjuntos — resolução comentada'),
  video(12, 'BFS: ideia e implementação'),
  video(13, 'Vídeo pendente', { status: 'Pending' }),
]

const question = (overrides: Partial<Question> = {}): Question => ({
  id: 7,
  title: 'Soma de subconjuntos',
  isExternal: false,
  questionPath: '/problemas/soma-subconjuntos.pdf',
  solutionPath: null,
  authorId: 1,
  authorUsername: 'marinaalves',
  videoSolutionId: 11,
  likes: 0,
  dislikes: 0,
  ...overrides,
})

function Location() {
  const location = useLocation()
  return <p data-testid="location">{location.pathname}</p>
}

function renderForm(session: Me, path: string, routes: FetchRoutes = {}) {
  const fetchResult = mockFetch({
    'GET /api/auth/me': { status: 200, body: session },
    'GET /api/videos': { status: 200, body: videos },
    ...routes,
  })
  const result = renderWithProviders(
    <>
      <Routes>
        <Route path="/questoes" element={<p>questions page</p>} />
        <Route path="/questoes/nova" element={<QuestionFormPage />} />
        <Route path="/questoes/:id" element={<p>question page</p>} />
        <Route path="/questoes/:id/editar" element={<QuestionFormPage />} />
      </Routes>
      <Location />
    </>,
    { initialEntries: [path] },
  )
  return { ...fetchResult, ...result }
}

const renderEdit = (session: Me, shown: Question, routes: FetchRoutes = {}) =>
  renderForm(session, `/questoes/${shown.id}/editar`, { [`GET /api/questions/${shown.id}`]: { status: 200, body: shown }, ...routes })

const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const save = () => fireEvent.click(screen.getByRole('button', { name: labels.save }))
const chooseOrigin = (name: string) => fireEvent.click(screen.getByRole('radio', { name: new RegExp(name.replace(/[()]/g, '\\$&')) }))

test('the new question page has crumbs, one h1, the lead, internal origin and only approved videos', async () => {
  renderForm(marina, '/questoes/nova')

  expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(labels.newTitle)
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(screen.getByText(labels.lead)).toHaveClass('ec-lead')
  const crumbs = screen.getByRole('navigation', { name: ptBR.breadcrumbs.label })
  expect(within(crumbs).getByRole('link', { name: ptBR.nav.questions })).toHaveAttribute('href', '/questoes')
  expect(within(crumbs).getByText(labels.newCrumb)).toHaveAttribute('aria-current', 'page')

  const origin = screen.getByRole('group', { name: labels.originLegend })
  expect(within(origin).getAllByRole('radio')).toHaveLength(2)
  expect(within(origin).getByRole('radio', { name: /Interna/ })).toBeChecked()
  expect(screen.getByLabelText(labels.statementLabel)).toHaveClass('ec-input--mono')
  expect(screen.getByLabelText(labels.statementLabel)).toHaveAccessibleDescription(labels.internalHint)

  const options = within(screen.getByLabelText(labels.videoLabel)).getAllByRole('option')
  expect(options.map((option) => option.textContent)).toEqual([
    labels.noVideo,
    'Soma de subconjuntos — resolução comentada',
    'BFS: ideia e implementação',
  ])
})

test('blank title and statement are required and nothing is sent', async () => {
  const { fetchMock } = renderForm(marina, '/questoes/nova')
  await screen.findByLabelText(labels.titleLabel)
  fill(labels.titleLabel, '   ')
  save()

  expect(await screen.findByText(messages.titleRequired)).toBeInTheDocument()
  expect(screen.getByText(messages.statementRequired)).toBeInTheDocument()
  expect(screen.getByLabelText(labels.titleLabel)).toHaveAttribute('aria-invalid', 'true')
  expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
})

test('an internal path rejects a scheme prefix and ".." segments', async () => {
  renderForm(marina, '/questoes/nova')
  await screen.findByLabelText(labels.titleLabel)
  fill(labels.titleLabel, 'Soma')
  fill(labels.statementLabel, 'https://codeforces.com/problem/1')
  fill(labels.solutionLabel, '/solucoes/../segredo')
  save()

  expect(await screen.findByText(messages.internalScheme)).toBeInTheDocument()
  expect(screen.getByText(messages.internalParent)).toBeInTheDocument()
})

test('an external path must be an http(s) URL and switching origin revalidates the paths', async () => {
  renderForm(marina, '/questoes/nova')
  await screen.findByLabelText(labels.titleLabel)
  fill(labels.titleLabel, 'Soma')
  fill(labels.statementLabel, 'https://codeforces.com/problem/1')
  chooseOrigin(labels.external)
  expect(screen.getByLabelText(labels.statementLabel)).toHaveAccessibleDescription(labels.externalHint)
  fill(labels.solutionLabel, 'javascript:alert(1)')
  save()

  expect(await screen.findByText(messages.externalUrl)).toBeInTheDocument()
  expect(screen.getAllByText(messages.externalUrl)).toHaveLength(1)

  chooseOrigin(labels.internal)
  expect(await screen.findAllByText(messages.internalScheme)).toHaveLength(2)
})

test('creating sends trimmed fields with a null solution, skips the link without a video and opens the question', async () => {
  const { calls } = renderForm(marina, '/questoes/nova', {
    'POST /api/questions': { status: 201, body: question({ id: 21, title: 'Soma', videoSolutionId: null }) },
  })
  await screen.findByLabelText(labels.titleLabel)
  fill(labels.titleLabel, '  Soma ')
  chooseOrigin(labels.external)
  fill(labels.statementLabel, ' https://codeforces.com/problem/1 ')
  fill(labels.solutionLabel, '   ')
  save()

  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/questoes\/21$/))
  expect(sentJson(calls('POST /api/questions')[0])).toEqual({
    title: 'Soma',
    isExternal: true,
    questionPath: 'https://codeforces.com/problem/1',
    solutionPath: null,
  })
  expect(await findToast(ptBR.toasts.questionCreated)).toHaveTextContent('Soma')
})

test('creating with a video creates first, then links it', async () => {
  const { calls, fetchMock } = renderForm(marina, '/questoes/nova', {
    'POST /api/questions': { status: 201, body: question({ id: 21, videoSolutionId: null }) },
    'PUT /api/questions/21/video': { status: 200, body: question({ id: 21, videoSolutionId: 12 }) },
  })
  await screen.findByLabelText(labels.titleLabel)
  fill(labels.titleLabel, 'Soma de subconjuntos')
  fill(labels.statementLabel, '/problemas/soma.pdf')
  fill(labels.solutionLabel, ' /solucoes/soma.cpp ')
  fill(labels.videoLabel, '12')
  save()

  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/questoes\/21$/))
  expect(sentJson(calls('POST /api/questions')[0])).toMatchObject({ isExternal: false, solutionPath: '/solucoes/soma.cpp' })
  expect(sentJson(calls('PUT /api/questions/21/video')[0])).toEqual({ videoId: 12 })
  const writes = fetchMock.mock.calls.filter(([, init]) => init?.method !== undefined && init.method !== 'GET')
  expect(writes.map(([input]) => input.toString())).toEqual(['/api/questions', '/api/questions/21/video'])
})

test('a failed link still opens the created question with an error toast', async () => {
  renderForm(marina, '/questoes/nova', {
    'POST /api/questions': { status: 201, body: question({ id: 21, videoSolutionId: null }) },
    'PUT /api/questions/21/video': { status: 404, body: { status: 404, detail: 'Video not found.' } },
  })
  await screen.findByLabelText(labels.titleLabel)
  fill(labels.titleLabel, 'Soma')
  fill(labels.statementLabel, '/problemas/soma.pdf')
  fill(labels.videoLabel, '12')
  save()

  expect(await findToast(ptBR.toasts.videoLinkFailed)).toHaveTextContent('Video not found.')
  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/questoes\/21$/))
})

test('an API error is shown inline and the form stays', async () => {
  renderForm(marina, '/questoes/nova', {
    'POST /api/questions': { status: 400, body: { status: 400, detail: 'The question title cannot be blank.' } },
  })
  await screen.findByLabelText(labels.titleLabel)
  fill(labels.titleLabel, 'Soma')
  fill(labels.statementLabel, '/problemas/soma.pdf')
  save()

  expect(await screen.findByRole('alert')).toHaveTextContent('The question title cannot be blank.')
  expect(screen.getByTestId('location')).toHaveTextContent('/questoes/nova')
})

test('Cancelar goes back to the list when creating', async () => {
  renderForm(marina, '/questoes/nova')
  fireEvent.click(await screen.findByRole('button', { name: labels.cancel }))
  expect(screen.getByTestId('location')).toHaveTextContent(/^\/questoes$/)
})

test('editing is prefilled with crumbs ending in the question and Editar', async () => {
  renderEdit(marina, question({ isExternal: true, questionPath: 'https://cses.fi/problemset/task/1', solutionPath: 'https://cses.fi/s' }))

  expect(await screen.findByLabelText(labels.titleLabel)).toHaveValue('Soma de subconjuntos')
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(labels.editTitle)
  expect(screen.getByRole('radio', { name: /Externa/ })).toBeChecked()
  expect(screen.getByLabelText(labels.statementLabel)).toHaveValue('https://cses.fi/problemset/task/1')
  expect(screen.getByLabelText(labels.solutionLabel)).toHaveValue('https://cses.fi/s')
  expect(screen.getByLabelText(labels.videoLabel)).toHaveValue('11')
  const crumbs = screen.getByRole('navigation', { name: ptBR.breadcrumbs.label })
  expect(within(crumbs).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/questoes', '/questoes/7'])
  expect(within(crumbs).getByText(labels.editCrumb)).toHaveAttribute('aria-current', 'page')
})

test('saving an edit with the same video skips the link call', async () => {
  const { calls } = renderEdit(marina, question(), {
    'PUT /api/questions/7': { status: 200, body: question({ title: 'Soma revisada' }) },
  })
  await screen.findByLabelText(labels.titleLabel)
  fill(labels.titleLabel, ' Soma revisada ')
  save()

  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/questoes\/7$/))
  expect(sentJson(calls('PUT /api/questions/7')[0])).toEqual({
    title: 'Soma revisada',
    isExternal: false,
    questionPath: '/problemas/soma-subconjuntos.pdf',
    solutionPath: null,
  })
  expect(calls('PUT /api/questions/7/video')).toHaveLength(0)
  expect(await findToast(ptBR.toasts.questionUpdated)).toHaveTextContent('Soma revisada')
})

test('an admin editing with a changed video unlinks it', async () => {
  const { calls } = renderEdit(admin, question({ authorId: 1 }), {
    'PUT /api/questions/7': { status: 200, body: question() },
    'PUT /api/questions/7/video': { status: 200, body: question({ videoSolutionId: null }) },
  })
  await screen.findByLabelText(labels.titleLabel)
  fill(labels.videoLabel, '')
  save()

  await waitFor(() => expect(calls('PUT /api/questions/7/video')).toHaveLength(1))
  expect(sentJson(calls('PUT /api/questions/7/video')[0])).toEqual({ videoId: null })
})

test('another user sees the forbidden state', async () => {
  renderEdit(other, question())
  expect(await screen.findByText(labels.forbiddenText)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: labels.save })).toBeNull()
})

test('a missing question shows not found', async () => {
  renderEdit(marina, question(), { 'GET /api/questions/7': { status: 404, body: { status: 404, detail: 'Question not found.' } } })
  expect(await screen.findByText(ptBR.states.notFound.title)).toBeInTheDocument()
})
