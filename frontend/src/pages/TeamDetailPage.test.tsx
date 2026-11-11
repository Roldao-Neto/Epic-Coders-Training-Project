import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import type { Me, Metric, Team, UserProfile } from '@/api/types'
import { RequireSession } from '@/auth/RequireSession'
import { queryKeys } from '@/api/queryKeys'
import { ptBR } from '@/i18n/pt-BR'
import { TeamDetailPage } from '@/pages/TeamDetailPage'
import { mockFetch, type FetchRoutes } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { findToast } from '@/test/toasts'

const labels = ptBR.teams
const user = (id: number, username: string): Me => ({
  id,
  username,
  email: `${username}@example.com`,
  role: 'user',
  githubName: null,
})
const marina = user(1, 'marinaalves')
const rafael = user(2, 'rafasouza')
const thiago = user(9, 'thiagokato')
const admin: Me = { ...user(50, 'prof'), role: 'admin' }

const team = (memberIds: number[], overrides: Partial<Team> = {}): Team => ({
  id: 1,
  name: 'Segfault Sem Fim',
  creationDate: '2026-03-12T12:00:00Z',
  creatorId: 1,
  managerId: 1,
  members: memberIds.map((id) => ({ id, username: `user${id}` })),
  ...overrides,
})

const fullTeam = team([1, 2, 3])
const metric: Metric = {
  attempts: 385,
  accepted: 128,
  wrongAnswer: 154,
  timeLimit: 47,
  memoryLimit: 9,
  runtimeError: 26,
  compilationError: 18,
  idlenessLimitExceeded: 2,
  securityViolation: 1,
}

const profile = (id: number, solvedCount: number): UserProfile => ({
  id,
  username: `user${id}`,
  creationDate: '2026-01-01T00:00:00Z',
  teamId: 1,
  isBannedFromVideos: false,
  metrics: { ...metric, attempts: 0, accepted: 0 },
  solved: Array.from({ length: solvedCount }, (_, index) => ({ id: index + 1, title: `Q${index + 1}` })),
  tried: [],
})

const notFound = { status: 404, body: { title: 'Not Found', detail: 'Team not found.' } }

function memberRoutes(shown: Team): FetchRoutes {
  return Object.fromEntries(
    shown.members.map((member) => [`GET /api/users/${member.id}`, { status: 200, body: profile(member.id, 10) }]),
  )
}

function TeamsLocation() {
  return <p data-testid="location">{useLocation().pathname}</p>
}

function renderDetail(session: Me, shown: Team | null, routes: FetchRoutes = {}, path = '/times/1') {
  const teamRoutes: FetchRoutes = shown
    ? {
        'GET /api/teams/1': { status: 200, body: shown },
        'GET /api/teams/1/metrics': { status: 200, body: metric },
        ...memberRoutes(shown),
      }
    : {}
  const fetchResult = mockFetch({
    'GET /api/auth/me': { status: 200, body: session },
    ...teamRoutes,
    ...routes,
  })
  const rendered = renderWithProviders(
    <Routes>
      <Route
        path="/times/:id"
        element={
          <RequireSession>
            <TeamDetailPage />
          </RequireSession>
        }
      />
      <Route path="/times" element={<TeamsLocation />} />
    </Routes>,
    { initialEntries: [path] },
  )
  return { ...fetchResult, ...rendered }
}

const findHeading = () => screen.findByRole('heading', { level: 1, name: fullTeam.name })
const actionNames = () =>
  screen
    .queryAllByRole('button')
    .filter((button) => button.getAttribute('aria-label') !== ptBR.toasts.close)
    .map((button) => button.textContent)

function bodyOf(call: Parameters<typeof fetch> | undefined): unknown {
  return JSON.parse(String(call?.[1]?.body))
}

test('the manager sees the crumbs, the lead and the manager actions', async () => {
  renderDetail(marina, fullTeam)
  await findHeading()

  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  const crumbs = screen.getByRole('navigation', { name: ptBR.breadcrumbs.label })
  expect(within(crumbs).getByRole('link', { name: labels.title })).toHaveAttribute('href', '/times')
  expect(within(crumbs).getByText(fullTeam.name)).toHaveAttribute('aria-current', 'page')
  expect(screen.getByText(`${labels.createdOn('12/03/2026')}${labels.managedByYou}`)).toBeInTheDocument()
  expect(actionNames()).toEqual([labels.rename, labels.transfer, labels.disband])
  expect(screen.getByRole('button', { name: labels.disband })).toHaveClass('ec-btn--danger-quiet')
})

test('a manager alone cannot transfer and sees why', async () => {
  renderDetail(marina, team([1]))
  const transfer = await screen.findByRole('button', { name: labels.transfer })
  expect(transfer).toBeDisabled()
  expect(transfer).toHaveAccessibleDescription(labels.transferAloneHint)
  expect(screen.getByText(labels.slots(1, 3))).toBeInTheDocument()
})

test('a member sees only Sair and leaving goes back to the list', async () => {
  const { calls } = renderDetail(rafael, fullTeam, {
    'DELETE /api/teams/1/members/me': { status: 204 },
  })
  await findHeading()
  expect(screen.getByText(labels.createdOn('12/03/2026'))).toBeInTheDocument()
  expect(actionNames()).toEqual([labels.leave])

  fireEvent.click(screen.getByRole('button', { name: labels.leave }))
  expect(await screen.findByTestId('location')).toHaveTextContent('/times')
  expect(calls('DELETE /api/teams/1/members/me')).toHaveLength(1)
  expect(await screen.findByText(ptBR.toasts.teamLeft)).toBeInTheDocument()
})

test('a failed leave shows an error toast with the API detail', async () => {
  renderDetail(rafael, fullTeam, {
    'DELETE /api/teams/1/members/me': { status: 409, body: { title: 'Conflict', detail: 'Not a member.' } },
  })
  fireEvent.click(await screen.findByRole('button', { name: labels.leave }))
  const errorToast = await findToast(ptBR.toasts.leaveFailed)
  expect(errorToast).toHaveClass('ec-b-danger')
  expect(errorToast).toHaveTextContent('Not a member.')
})

test('a user without a team joins a team with a free slot', async () => {
  const openTeam = team([1, 2])
  const joined = team([1, 2, 9])
  const { calls } = renderDetail(thiago, openTeam, {
    'GET /api/teams': { status: 200, body: [openTeam] },
    'GET /api/teams/1': [
      { status: 200, body: openTeam },
      { status: 200, body: joined },
    ],
    'POST /api/teams/1/members': { status: 200, body: joined },
    'GET /api/users/9': { status: 200, body: profile(9, 0) },
  })
  fireEvent.click(await screen.findByRole('button', { name: labels.join }))

  expect(await screen.findByText('user9')).toBeInTheDocument()
  expect(await screen.findByText(ptBR.toasts.teamJoined)).toBeInTheDocument()
  expect(calls('POST /api/teams/1/members')).toHaveLength(1)
  await waitFor(() => expect(actionNames()).toEqual([labels.leave]))
})

test('a join conflict shows an error toast and drops the join action once the team is full', async () => {
  const openTeam = team([1, 2])
  const filled = team([1, 2, 3])
  const { calls } = renderDetail(thiago, openTeam, {
    'GET /api/teams': [
      { status: 200, body: [openTeam] },
      { status: 200, body: [filled] },
    ],
    'GET /api/teams/1': [
      { status: 200, body: openTeam },
      { status: 200, body: filled },
    ],
    'POST /api/teams/1/members': { status: 409, body: { title: 'Conflict', detail: 'The team is full.' } },
    'GET /api/users/3': { status: 200, body: profile(3, 0) },
  })
  fireEvent.click(await screen.findByRole('button', { name: labels.join }))

  expect(await findToast(ptBR.toasts.joinFailed)).toHaveTextContent('The team is full.')
  expect(await screen.findByText(labels.slots(3, 3))).toBeInTheDocument()
  expect(actionNames()).toEqual([])
  expect(calls('GET /api/teams')).toHaveLength(2)
})

test('an outsider sees no action on a full team or while having a team', async () => {
  renderDetail(thiago, fullTeam, { 'GET /api/teams': { status: 200, body: [fullTeam] } })
  await findHeading()
  expect(actionNames()).toEqual([])
})

test('an outsider who already has a team sees no join action', async () => {
  const openTeam = team([1, 2])
  const { calls } = renderDetail(thiago, openTeam, {
    'GET /api/teams': { status: 200, body: [openTeam, team([9], { id: 2, name: 'Bit a Bit', managerId: 9 })] },
  })
  await findHeading()
  await waitFor(() => expect(calls('GET /api/teams')).toHaveLength(1))
  expect(actionNames()).toEqual([])
})

test('an admin sees the team without actions', async () => {
  renderDetail(admin, fullTeam)
  await findHeading()
  expect(await screen.findByText(ptBR.metrics.attempts)).toBeInTheDocument()
  expect(actionNames()).toEqual([])
})

test('renaming sends the trimmed name and shows the new name without refetching the team', async () => {
  const renamed = { ...fullTeam, name: 'Bit a Bit' }
  const { calls } = renderDetail(marina, fullTeam, {
    'PUT /api/teams/1': { status: 200, body: renamed },
  })
  expect(await screen.findByText(ptBR.metrics.attempts)).toBeInTheDocument()
  fireEvent.click(await screen.findByRole('button', { name: labels.rename }))
  const dialog = screen.getByRole('dialog', { name: ptBR.dialogs.renameTeam.title })
  expect(within(dialog).getByRole('textbox')).toHaveValue(fullTeam.name)
  fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: '  Bit a Bit ' } })
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.renameTeam.confirm }))

  expect(await screen.findByRole('heading', { level: 1, name: 'Bit a Bit' })).toBeInTheDocument()
  expect(bodyOf(calls('PUT /api/teams/1')[0])).toEqual({ name: 'Bit a Bit' })
  expect(await screen.findByText(ptBR.toasts.teamRenamed)).toBeInTheDocument()
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(calls('GET /api/teams/1')).toHaveLength(1)
  expect(calls('GET /api/teams/1/metrics')).toHaveLength(1)
})

test('a rename error stays inline in the dialog', async () => {
  renderDetail(marina, fullTeam, {
    'PUT /api/teams/1': { status: 403, body: { title: 'Forbidden', detail: 'Only the manager can rename.' } },
  })
  fireEvent.click(await screen.findByRole('button', { name: labels.rename }))
  const dialog = screen.getByRole('dialog', { name: ptBR.dialogs.renameTeam.title })
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.renameTeam.confirm }))
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Only the manager can rename.')
})

test('transferring sends the chosen member and drops the manager actions', async () => {
  const transferred = { ...fullTeam, managerId: 2 }
  const { calls } = renderDetail(marina, fullTeam, {
    'GET /api/teams/1': [
      { status: 200, body: fullTeam },
      { status: 200, body: transferred },
    ],
    'PUT /api/teams/1/manager': { status: 200, body: transferred },
  })
  fireEvent.click(await screen.findByRole('button', { name: labels.transfer }))
  const dialog = screen.getByRole('dialog', { name: ptBR.dialogs.transfer.title })
  fireEvent.change(within(dialog).getByRole('combobox'), { target: { value: '2' } })
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.transfer.confirm }))

  expect(await screen.findByText(ptBR.toasts.managerTransferred)).toBeInTheDocument()
  expect(bodyOf(calls('PUT /api/teams/1/manager')[0])).toEqual({ userId: 2 })
  await waitFor(() => expect(actionNames()).toContain(labels.leave))
  expect(actionNames()).not.toContain(labels.rename)
})

test('disbanding needs the typed name, then goes back to the list and drops the team cache', async () => {
  const { calls, queryClient } = renderDetail(marina, fullTeam, { 'DELETE /api/teams/1': { status: 204 } })
  fireEvent.click(await screen.findByRole('button', { name: labels.disband }))
  const dialog = screen.getByRole('dialog', { name: ptBR.dialogs.disbandTeam.title(fullTeam.name) })
  const confirm = within(dialog).getByRole('button', { name: ptBR.dialogs.disbandTeam.confirm })
  expect(confirm).toBeDisabled()

  fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Segfault' } })
  expect(confirm).toBeDisabled()
  fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: fullTeam.name } })
  expect(confirm).toBeEnabled()
  fireEvent.click(confirm)

  expect(await screen.findByTestId('location')).toHaveTextContent('/times')
  expect(calls('DELETE /api/teams/1')).toHaveLength(1)
  expect(await screen.findByText(ptBR.toasts.teamDisbanded)).toBeInTheDocument()
  expect(queryClient.getQueryData(queryKeys.team(1))).toBeUndefined()
  expect(queryClient.getQueryData(queryKeys.teamMetrics(1))).toBeUndefined()
  expect(calls('GET /api/teams/1')).toHaveLength(1)
})

test('the metrics show the KPIs and one chart row per verdict', async () => {
  renderDetail(rafael, fullTeam)
  const kpi = (label: string) => screen.getByText(label).closest('.ec-kpi')
  expect(await screen.findByText(ptBR.metrics.attempts)).toBeInTheDocument()
  expect(kpi(ptBR.metrics.attempts)).toHaveTextContent('385')
  expect(kpi(ptBR.metrics.accepted)).toHaveTextContent('128')
  expect(kpi(ptBR.metrics.acceptanceRate)).toHaveTextContent('33%')
  expect(screen.getByText(labels.metricsTitle)).toBeInTheDocument()
  expect(screen.getAllByRole('listitem', { name: /tentativa/ })).toHaveLength(8)
  expect(screen.getByRole('listitem', { name: ptBR.metrics.rowLabel('WA', 154, 40) })).toBeInTheDocument()
})

test('members show their solved count, omitted when the profile is not found', async () => {
  renderDetail(rafael, fullTeam, {
    'GET /api/users/1': { status: 200, body: profile(1, 61) },
    'GET /api/users/3': notFound,
  })
  await findHeading()
  expect(screen.getByText(labels.slots(3, 3))).toBeInTheDocument()
  expect(await screen.findByText(ptBR.members.solved(61))).toBeInTheDocument()
  expect(await screen.findByText(ptBR.members.solved(10))).toBeInTheDocument()

  const missing = screen.getByText('user3').closest('li') as HTMLElement
  await waitFor(() => expect(within(missing).queryByText(/resolvid/)).toBeNull())
  const manager = screen.getByText('user1').closest('li') as HTMLElement
  expect(within(manager).getByText(ptBR.members.manager)).toBeInTheDocument()
})

test('member rows link to their profiles, the own row to Meu perfil', async () => {
  renderDetail(rafael, fullTeam)
  await findHeading()
  const members = screen.getByRole('heading', { level: 2, name: ptBR.members.title }).closest('section') as HTMLElement
  expect(within(members).getByRole('link', { name: /user1/ })).toHaveClass('ec-li')
  expect(within(members).getByRole('link', { name: /user1/ })).toHaveAttribute('href', '/perfil/1')
  expect(within(members).getByRole('link', { name: /user2/ })).toHaveAttribute('href', '/perfil')
  expect(within(members).getByRole('link', { name: /user3/ })).toHaveAttribute('href', '/perfil/3')
})

test('an unknown team shows the not found state', async () => {
  renderDetail(marina, null, { 'GET /api/teams/1': notFound })
  expect(await screen.findByRole('heading', { name: ptBR.states.notFound.title })).toBeInTheDocument()
})

test('an invalid id shows the not found state without requesting the team', async () => {
  const { calls } = renderDetail(marina, null, {}, '/times/abc')
  expect(await screen.findByRole('heading', { name: ptBR.states.notFound.title })).toBeInTheDocument()
  expect(calls('GET /api/teams/abc')).toHaveLength(0)
})
