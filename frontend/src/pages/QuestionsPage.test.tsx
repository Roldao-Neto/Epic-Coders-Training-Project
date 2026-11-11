import { fireEvent, screen, within } from '@testing-library/react'
import type { Me, Question, UserProfile } from '@/api/types'
import { ptBR } from '@/i18n/pt-BR'
import { QuestionsPage } from '@/pages/QuestionsPage'
import { mockFetch, type FetchRoutes } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'

const labels = ptBR.questions
const marina: Me = { id: 1, username: 'marinaalves', email: 'marina@example.com', role: 'user', githubName: null }
const admin: Me = { id: 50, username: 'prof', email: 'prof@example.com', role: 'admin', githubName: null }

const question = (id: number, title: string, overrides: Partial<Question> = {}): Question => ({
  id,
  title,
  isExternal: false,
  questionPath: `questoes/${id}/enunciado.pdf`,
  solutionPath: null,
  authorId: 1,
  authorUsername: 'marinaalves',
  videoSolutionId: null,
  likes: id * 10,
  dislikes: 0,
  ...overrides,
})

const subsetSum = question(1, 'Soma de subconjuntos', { videoSolutionId: 9 })
const canteenQueue = question(2, 'Fila do bandejão')
const watermelon = question(3, 'Watermelon', {
  isExternal: true,
  questionPath: 'https://www.codeforces.com/problemset/problem/4/A',
  authorId: null,
  authorUsername: null,
  videoSolutionId: 12,
})
const segmentTree = question(4, 'Árvore de segmentos', {
  isExternal: true,
  questionPath: 'https://cses.fi/problemset/task/1648',
})
const allQuestions = [subsetSum, canteenQueue, watermelon, segmentTree]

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
  solved: [{ id: 1, title: subsetSum.title }],
  tried: [
    { id: 2, title: canteenQueue.title, lastVerdict: 'TimeLimit' },
    { id: 3, title: watermelon.title, lastVerdict: null },
  ],
}

function renderQuestions(session: Me, routes: FetchRoutes = {}) {
  const profileRoute: FetchRoutes = session.role === 'user' ? { 'GET /api/users/me': { status: 200, body: profile } } : {}
  const fetchResult = mockFetch({
    'GET /api/auth/me': { status: 200, body: session },
    'GET /api/questions': { status: 200, body: allQuestions },
    ...profileRoute,
    ...routes,
  })
  return { ...fetchResult, ...renderWithProviders(<QuestionsPage />, { initialEntries: ['/questoes'] }) }
}

const chip = (name: string) => within(screen.getByRole('group', { name: labels.filtersLabel })).getByRole('button', { name })
const questionList = () => document.querySelector<HTMLElement>('ul.ec-list')
const shownTitles = () =>
  within(questionList() as HTMLElement)
    .getAllByRole('link')
    .map((link) => link.querySelector('.ec-li__title')?.textContent)
const findRow = async (title: string) => (await screen.findByText(title)).closest('a') as HTMLElement
const countLine = () => screen.getByText(/^Mostrando/)

test('shows the heading, the new question link and every question with badges, origin and likes', async () => {
  renderQuestions(marina)
  const subsetRow = await findRow(subsetSum.title)

  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(screen.getByRole('heading', { level: 1, name: labels.title })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: labels.newQuestion })).toHaveAttribute('href', '/questoes/nova')
  expect(shownTitles()).toEqual(allQuestions.map(({ title }) => title))
  expect(subsetRow).toHaveAttribute('href', '/questoes/1')
  expect(subsetRow).toHaveTextContent(ptBR.badges.authored)
  expect(subsetRow).toHaveTextContent(ptBR.badges.videoSolution)
  expect(subsetRow).toHaveTextContent(`10${ptBR.reactions.likesSuffix}`)

  const watermelonRow = await findRow(watermelon.title)
  expect(watermelonRow).toHaveTextContent(ptBR.badges.recommended)
  expect(watermelonRow).toHaveTextContent('codeforces.com')
  expect(countLine()).toHaveTextContent(labels.count(4, 4))
  expect(countLine()).toHaveAttribute('aria-live', 'polite')
})

test('chips start unpressed, toggle aria-pressed and combine kinds as a union with the video chip intersecting', async () => {
  renderQuestions(marina)
  await findRow(subsetSum.title)
  for (const name of [labels.authored, labels.recommended, labels.withVideo]) {
    expect(chip(name)).toHaveAttribute('aria-pressed', 'false')
  }

  fireEvent.click(chip(labels.authored))
  expect(chip(labels.authored)).toHaveAttribute('aria-pressed', 'true')
  expect(shownTitles()).toEqual([subsetSum.title, canteenQueue.title])
  expect(countLine()).toHaveTextContent(`${labels.count(2, 4)}${labels.activeFilters([labels.authored])}`)

  fireEvent.click(chip(labels.recommended))
  expect(shownTitles()).toEqual(allQuestions.map(({ title }) => title))

  fireEvent.click(chip(labels.withVideo))
  expect(shownTitles()).toEqual([subsetSum.title, watermelon.title])
  expect(countLine()).toHaveTextContent(
    `${labels.count(2, 4)}${labels.activeFilters([labels.authored, labels.recommended, labels.withVideo])}`,
  )

  fireEvent.click(chip(labels.authored))
  expect(chip(labels.authored)).toHaveAttribute('aria-pressed', 'false')
  expect(shownTitles()).toEqual([watermelon.title])
})

test('search matches titles ignoring case and accents', async () => {
  renderQuestions(marina)
  await findRow(subsetSum.title)

  fireEvent.change(screen.getByRole('searchbox', { name: labels.searchLabel }), { target: { value: 'ARVORE' } })
  expect(shownTitles()).toEqual([segmentTree.title])
  expect(countLine()).toHaveTextContent(labels.count(1, 4))

  fireEvent.change(screen.getByRole('searchbox', { name: labels.searchLabel }), { target: { value: 'bandejao' } })
  expect(shownTitles()).toEqual([canteenQueue.title])
})

test('no match shows the filtered empty state and "Limpar filtros" resets search and chips', async () => {
  renderQuestions(marina)
  await findRow(subsetSum.title)

  fireEvent.click(chip(labels.recommended))
  fireEvent.change(screen.getByRole('searchbox', { name: labels.searchLabel }), { target: { value: 'bandejão' } })
  expect(screen.getByRole('heading', { name: labels.noMatches.title })).toBeInTheDocument()
  expect(countLine()).toHaveTextContent(labels.count(0, 4))

  fireEvent.click(screen.getByRole('button', { name: labels.noMatches.clear }))
  expect(shownTitles()).toHaveLength(4)
  expect(chip(labels.recommended)).toHaveAttribute('aria-pressed', 'false')
  expect(screen.getByRole('searchbox', { name: labels.searchLabel })).toHaveValue('')
})

test('a user sees solved, tried with and without last verdict, and untried statuses from the profile', async () => {
  const { calls } = renderQuestions(marina)

  const solvedRow = await findRow(subsetSum.title)
  expect(await within(solvedRow).findByText(labels.solved)).toBeInTheDocument()
  expect(within(solvedRow).getByTitle('Accepted')).toHaveTextContent('AC')

  const triedRow = await findRow(canteenQueue.title)
  expect(within(triedRow).getByText(labels.tried)).toBeInTheDocument()
  expect(within(triedRow).getByTitle('Time Limit')).toHaveTextContent('TLE')

  const triedWithoutVerdictRow = await findRow(watermelon.title)
  expect(within(triedWithoutVerdictRow).getByText(labels.tried)).toBeInTheDocument()
  expect(triedWithoutVerdictRow.querySelector('.ec-verdict')).toBeNull()

  const untriedRow = await findRow(segmentTree.title)
  expect(within(untriedRow).getByText(labels.untried)).toBeInTheDocument()
  expect(calls('GET /api/users/me')).toHaveLength(1)
})

test('an admin sees no status and the profile is never requested', async () => {
  const { calls } = renderQuestions(admin)
  const row = await findRow(subsetSum.title)

  expect(screen.getByRole('link', { name: labels.newQuestion })).toBeInTheDocument()
  expect(within(row).queryByText(labels.solved)).toBeNull()
  expect(screen.queryByText(labels.untried)).toBeNull()
  expect(document.querySelector('.ec-verdict')).toBeNull()
  expect(calls('GET /api/users/me')).toHaveLength(0)
})

test('an empty bank shows the empty state', async () => {
  renderQuestions(marina, { 'GET /api/questions': { status: 200, body: [] } })

  expect(await screen.findByRole('heading', { name: labels.empty.title })).toBeInTheDocument()
  expect(questionList()).toBeNull()
})

test('an API error shows the questions error state and retries', async () => {
  const { calls } = renderQuestions(marina, {
    'GET /api/questions': [
      { status: 500, body: { title: 'Server error', detail: 'Banco indisponível' } },
      { status: 200, body: allQuestions },
    ],
  })

  expect(await screen.findByRole('heading', { name: labels.loadError })).toBeInTheDocument()
  expect(screen.getByText('Banco indisponível')).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: ptBR.states.error.retry }))
  expect(await findRow(subsetSum.title)).toBeInTheDocument()
  expect(calls('GET /api/questions')).toHaveLength(2)
})
