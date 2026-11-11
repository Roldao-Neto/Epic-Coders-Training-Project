import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import type { Me, StudyGroup } from '@/api/types'
import { RequireSession } from '@/auth/RequireSession'
import { queryKeys } from '@/api/queryKeys'
import { ptBR } from '@/i18n/pt-BR'
import { StudyGroupDetailPage } from '@/pages/StudyGroupDetailPage'
import { mockFetch, type FetchRoutes } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { findToast } from '@/test/toasts'

const labels = ptBR.groups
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

const group = (memberIds: number[], overrides: Partial<StudyGroup> = {}): StudyGroup => ({
  id: 1,
  name: 'Grafos às quartas',
  creatorId: 1,
  managerId: 1,
  members: memberIds.map((id) => ({ id, username: `user${id}` })),
  ...overrides,
})

const bigGroup = group([1, 2, 3, 4, 5])
const notFound = { status: 404, body: { title: 'Not Found', detail: 'Study group not found.' } }

function GroupsLocation() {
  return <p data-testid="location">{useLocation().pathname}</p>
}

function renderDetail(session: Me, shown: StudyGroup | null, routes: FetchRoutes = {}, path = '/grupos/1') {
  const fetchResult = mockFetch({
    'GET /api/auth/me': { status: 200, body: session },
    ...(shown ? { 'GET /api/study-groups/1': { status: 200, body: shown } } : {}),
    ...routes,
  })
  const rendered = renderWithProviders(
    <Routes>
      <Route
        path="/grupos/:id"
        element={
          <RequireSession>
            <StudyGroupDetailPage />
          </RequireSession>
        }
      />
      <Route path="/grupos" element={<GroupsLocation />} />
    </Routes>,
    { initialEntries: [path] },
  )
  return { ...fetchResult, ...rendered }
}

const findHeading = () => screen.findByRole('heading', { level: 1, name: bigGroup.name })
const actionNames = () =>
  screen
    .queryAllByRole('button')
    .filter((button) => button.getAttribute('aria-label') !== ptBR.toasts.close)
    .map((button) => button.textContent)

function bodyOf(call: Parameters<typeof fetch> | undefined): unknown {
  return JSON.parse(String(call?.[1]?.body))
}

test('the manager sees the crumbs, the lead, the members and the manager actions', async () => {
  const { calls } = renderDetail(marina, bigGroup)
  await findHeading()

  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  const crumbs = screen.getByRole('navigation', { name: ptBR.breadcrumbs.label })
  expect(within(crumbs).getByRole('link', { name: labels.title })).toHaveAttribute('href', '/grupos')
  expect(within(crumbs).getByText(bigGroup.name)).toHaveAttribute('aria-current', 'page')
  expect(screen.getByText(`${ptBR.members.count(5)}${labels.managedByYou}`)).toBeInTheDocument()
  expect(actionNames()).toEqual([labels.rename, labels.transfer, labels.disband])

  const members = screen.getByRole('heading', { level: 2, name: ptBR.members.title }).closest('section') as HTMLElement
  expect(within(members).getByText(ptBR.members.count(5))).toBeInTheDocument()
  expect(within(members).getAllByRole('listitem')).toHaveLength(5)
  expect(within(members).queryByText(/resolvid/)).toBeNull()
  expect(calls('GET /api/users/1')).toHaveLength(0)
})

test('member rows link to their profiles, the own row to Meu perfil', async () => {
  renderDetail(rafael, bigGroup)
  await findHeading()
  const members = screen.getByRole('heading', { level: 2, name: ptBR.members.title }).closest('section') as HTMLElement
  expect(within(members).getAllByRole('link')).toHaveLength(5)
  expect(within(members).getByRole('link', { name: /user1/ })).toHaveAttribute('href', '/perfil/1')
  expect(within(members).getByRole('link', { name: /user2/ })).toHaveAttribute('href', '/perfil')
})

test('a manager alone cannot transfer and sees why', async () => {
  renderDetail(marina, group([1]))
  const transfer = await screen.findByRole('button', { name: labels.transfer })
  expect(transfer).toBeDisabled()
  expect(transfer).toHaveAccessibleDescription(labels.transferAloneHint)
})

test('a member sees only Sair and leaving goes back to the list', async () => {
  const { calls } = renderDetail(rafael, bigGroup, {
    'DELETE /api/study-groups/1/members/me': { status: 204 },
  })
  await findHeading()
  expect(screen.getAllByText(ptBR.members.count(5))).toHaveLength(2)
  expect(actionNames()).toEqual([labels.leave])

  fireEvent.click(screen.getByRole('button', { name: labels.leave }))
  expect(await screen.findByTestId('location')).toHaveTextContent('/grupos')
  expect(calls('DELETE /api/study-groups/1/members/me')).toHaveLength(1)
  expect(await screen.findByText(ptBR.toasts.groupLeft)).toBeInTheDocument()
})

test('any non-member user can join, without a member limit', async () => {
  const joined = group([1, 2, 3, 4, 5, 9])
  const { calls } = renderDetail(thiago, bigGroup, {
    'GET /api/study-groups/1': [
      { status: 200, body: bigGroup },
      { status: 200, body: joined },
    ],
    'POST /api/study-groups/1/members': { status: 200, body: joined },
  })
  fireEvent.click(await screen.findByRole('button', { name: labels.join }))

  expect(await screen.findByText('user9')).toBeInTheDocument()
  expect(await screen.findByText(ptBR.toasts.groupJoined)).toBeInTheDocument()
  expect(calls('POST /api/study-groups/1/members')).toHaveLength(1)
  await waitFor(() => expect(actionNames()).toEqual([labels.leave]))
})

test('a failed join shows an error toast with the API detail', async () => {
  renderDetail(thiago, bigGroup, {
    'POST /api/study-groups/1/members': { status: 409, body: { title: 'Conflict', detail: 'Already a member.' } },
  })
  fireEvent.click(await screen.findByRole('button', { name: labels.join }))
  const errorToast = await findToast(ptBR.toasts.joinFailed)
  expect(errorToast).toHaveClass('ec-b-danger')
  expect(errorToast).toHaveTextContent('Already a member.')
})

test('an admin sees the group without actions', async () => {
  renderDetail(admin, bigGroup)
  await findHeading()
  expect(actionNames()).toEqual([])
})

test('renaming sends the trimmed name and shows the new name', async () => {
  const renamed = { ...bigGroup, name: 'DP às sextas' }
  const { calls } = renderDetail(marina, bigGroup, {
    'GET /api/study-groups/1': [
      { status: 200, body: bigGroup },
      { status: 200, body: renamed },
    ],
    'PUT /api/study-groups/1': { status: 200, body: renamed },
  })
  fireEvent.click(await screen.findByRole('button', { name: labels.rename }))
  const dialog = screen.getByRole('dialog', { name: ptBR.dialogs.renameGroup.title })
  expect(within(dialog).getByRole('textbox')).toHaveValue(bigGroup.name)
  fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: ' DP às sextas  ' } })
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.renameGroup.confirm }))

  expect(await screen.findByRole('heading', { level: 1, name: 'DP às sextas' })).toBeInTheDocument()
  expect(bodyOf(calls('PUT /api/study-groups/1')[0])).toEqual({ name: 'DP às sextas' })
  expect(await screen.findByText(ptBR.toasts.groupRenamed)).toBeInTheDocument()
})

test('a rename error stays inline in the dialog', async () => {
  renderDetail(marina, bigGroup, {
    'PUT /api/study-groups/1': { status: 403, body: { title: 'Forbidden', detail: 'Only the manager can rename.' } },
  })
  fireEvent.click(await screen.findByRole('button', { name: labels.rename }))
  const dialog = screen.getByRole('dialog', { name: ptBR.dialogs.renameGroup.title })
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.renameGroup.confirm }))
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Only the manager can rename.')
})

test('transferring sends the chosen member and drops the manager actions', async () => {
  const transferred = { ...bigGroup, managerId: 2 }
  const { calls } = renderDetail(marina, bigGroup, {
    'GET /api/study-groups/1': [
      { status: 200, body: bigGroup },
      { status: 200, body: transferred },
    ],
    'PUT /api/study-groups/1/manager': { status: 200, body: transferred },
  })
  fireEvent.click(await screen.findByRole('button', { name: labels.transfer }))
  const dialog = screen.getByRole('dialog', { name: ptBR.dialogs.transfer.title })
  expect(within(dialog).getByText(ptBR.dialogs.transfer.groupText)).toBeInTheDocument()
  fireEvent.change(within(dialog).getByRole('combobox'), { target: { value: '2' } })
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.transfer.confirm }))

  expect(await screen.findByText(ptBR.toasts.managerTransferred)).toBeInTheDocument()
  expect(bodyOf(calls('PUT /api/study-groups/1/manager')[0])).toEqual({ userId: 2 })
  await waitFor(() => expect(actionNames()).toEqual([labels.leave]))
})

test('disbanding needs the typed name, then goes back to the list and drops the group cache', async () => {
  const { calls, queryClient } = renderDetail(marina, bigGroup, { 'DELETE /api/study-groups/1': { status: 204 } })
  fireEvent.click(await screen.findByRole('button', { name: labels.disband }))
  const dialog = screen.getByRole('dialog', { name: ptBR.dialogs.disbandGroup.title(bigGroup.name) })
  expect(dialog).toHaveTextContent(ptBR.dialogs.disbandGroup.text(5))
  const confirm = within(dialog).getByRole('button', { name: ptBR.dialogs.disbandGroup.confirm })
  expect(confirm).toBeDisabled()

  fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: bigGroup.name } })
  expect(confirm).toBeEnabled()
  fireEvent.click(confirm)

  expect(await screen.findByTestId('location')).toHaveTextContent('/grupos')
  expect(calls('DELETE /api/study-groups/1')).toHaveLength(1)
  expect(await screen.findByText(ptBR.toasts.groupDisbanded)).toBeInTheDocument()
  expect(queryClient.getQueryData(queryKeys.studyGroup(1))).toBeUndefined()
  expect(calls('GET /api/study-groups/1')).toHaveLength(1)
})

test('an unknown group shows the not found state', async () => {
  renderDetail(marina, null, { 'GET /api/study-groups/1': notFound })
  expect(await screen.findByRole('heading', { name: ptBR.states.notFound.title })).toBeInTheDocument()
})

test('an invalid id shows the not found state without requesting the group', async () => {
  const { calls } = renderDetail(marina, null, {}, '/grupos/0')
  expect(await screen.findByRole('heading', { name: ptBR.states.notFound.title })).toBeInTheDocument()
  expect(calls('GET /api/study-groups/0')).toHaveLength(0)
})
