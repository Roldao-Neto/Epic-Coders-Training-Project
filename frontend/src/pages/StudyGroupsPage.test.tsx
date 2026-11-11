import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import type { Me, StudyGroup } from '@/api/types'
import { RequireSession } from '@/auth/RequireSession'
import { ptBR } from '@/i18n/pt-BR'
import { StudyGroupsPage } from '@/pages/StudyGroupsPage'
import { mockFetch, type FetchRoutes } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { findToast } from '@/test/toasts'

const labels = ptBR.groups
const marina: Me = { id: 1, username: 'marinaalves', email: 'marina@example.com', role: 'user', githubName: null }
const admin: Me = { id: 50, username: 'prof', email: 'prof@example.com', role: 'admin', githubName: null }

const group = (id: number, name: string, memberIds: number[]): StudyGroup => ({
  id,
  name,
  creatorId: memberIds[0],
  managerId: memberIds[0],
  members: memberIds.map((memberId) => ({ id: memberId, username: `user${memberId}` })),
})

const graphs = group(1, 'Grafos às quintas', [2, 1, 3, 4, 5])
const dp = group(2, 'DP para calouros', [6, 1, 7])
const geometry = group(3, 'Geometria sem medo', [7, 8])

function GroupLocation() {
  return <p data-testid="location">{useLocation().pathname}</p>
}

function renderGroups(session: Me, routes: FetchRoutes) {
  const fetchResult = mockFetch({ 'GET /api/auth/me': { status: 200, body: session }, ...routes })
  const rendered = renderWithProviders(
    <Routes>
      <Route
        path="/grupos"
        element={
          <RequireSession>
            <StudyGroupsPage />
          </RequireSession>
        }
      />
      <Route path="/grupos/:id" element={<GroupLocation />} />
    </Routes>,
    { initialEntries: ['/grupos'] },
  )
  return { ...fetchResult, ...rendered }
}

async function findCard(name: string) {
  const link = await screen.findByRole('link', { name })
  expect(link).toHaveAttribute('href', expect.stringMatching(/^\/grupos\/\d+$/))
  return link.closest('li.ec-card') as HTMLElement
}

const allTab = (count: number) => screen.getByRole('tab', { name: `${labels.tabAll} ${count}` })
const mineTab = (count: number) => screen.getByRole('tab', { name: `${labels.tabMine} ${count}` })

test('a user sees one h1, both tab counts, badges, join buttons and the first 4 members', async () => {
  renderGroups(marina, { 'GET /api/study-groups': { status: 200, body: [graphs, dp, geometry] } })
  const graphsCard = await findCard(graphs.name)

  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(screen.getByRole('heading', { level: 1, name: labels.title })).toBeInTheDocument()
  expect(allTab(3)).toHaveAttribute('aria-selected', 'true')
  expect(mineTab(2)).toHaveAttribute('aria-selected', 'false')

  expect(within(graphsCard).getByText(labels.yours)).toHaveClass('ec-badge', 'ec-b-success')
  expect(within(graphsCard).getByText(ptBR.members.count(5))).toBeInTheDocument()
  const slots = within(graphsCard).getAllByRole('listitem')
  expect(slots).toHaveLength(4)
  expect(slots[0]).toHaveTextContent('user2')
  expect(slots[0]).toHaveTextContent(ptBR.members.manager)
  expect(within(graphsCard).queryByText(ptBR.members.freeSlot)).toBeNull()

  const geometryCard = await findCard(geometry.name)
  expect(within(geometryCard).getByRole('button', { name: labels.join })).toBeEnabled()
  expect(screen.getByRole('button', { name: labels.create })).toBeEnabled()
})

test('the "Meus grupos" tab lists only the user groups', async () => {
  renderGroups(marina, { 'GET /api/study-groups': { status: 200, body: [graphs, dp, geometry] } })
  await findCard(geometry.name)

  fireEvent.mouseDown(mineTab(2))
  const panel = screen.getByRole('tabpanel')
  expect(within(panel).getByRole('link', { name: graphs.name })).toBeInTheDocument()
  expect(within(panel).getByRole('link', { name: dp.name })).toBeInTheDocument()
  expect(within(panel).queryByRole('link', { name: geometry.name })).toBeNull()
})

test('"Meus grupos" without groups invites to join or create', async () => {
  renderGroups(marina, { 'GET /api/study-groups': { status: 200, body: [geometry] } })
  await findCard(geometry.name)

  fireEvent.mouseDown(mineTab(0))
  expect(screen.getByRole('heading', { name: labels.emptyMine.title })).toBeInTheDocument()
  expect(screen.getByText(labels.emptyMine.text)).toBeInTheDocument()
})

test('an admin sees only the "Todos" tab and no actions', async () => {
  renderGroups(admin, { 'GET /api/study-groups': { status: 200, body: [graphs, geometry] } })
  await findCard(graphs.name)

  expect(screen.getAllByRole('tab')).toHaveLength(1)
  expect(allTab(2)).toBeInTheDocument()
  expect(screen.queryByRole('button')).toBeNull()
  expect(screen.queryByText(labels.yours)).toBeNull()
})

test('joining calls the API, updates the card and the tab count and shows a toast', async () => {
  const joined = { ...geometry, members: [...geometry.members, { id: marina.id, username: marina.username }] }
  const { calls } = renderGroups(marina, {
    'GET /api/study-groups': { status: 200, body: [graphs, geometry] },
    'POST /api/study-groups/3/members': { status: 200, body: joined },
  })
  const card = await findCard(geometry.name)
  fireEvent.click(within(card).getByRole('button', { name: labels.join }))

  expect(await within(card).findByText(labels.yours)).toBeInTheDocument()
  expect(within(card).getByText(marina.username)).toBeInTheDocument()
  expect(within(card).getByText(ptBR.members.count(3))).toBeInTheDocument()
  expect(mineTab(2)).toBeInTheDocument()
  expect(await screen.findByText(ptBR.toasts.groupJoined)).toBeInTheDocument()
  expect(calls('POST /api/study-groups/3/members')).toHaveLength(1)
})

test('a join error shows an error toast with the API detail', async () => {
  renderGroups(marina, {
    'GET /api/study-groups': { status: 200, body: [geometry] },
    'POST /api/study-groups/3/members': { status: 404, body: { title: 'Not Found', detail: 'Study group not found.' } },
  })
  const card = await findCard(geometry.name)
  fireEvent.click(within(card).getByRole('button', { name: labels.join }))

  const errorToast = await findToast(ptBR.toasts.joinFailed)
  expect(errorToast).toHaveClass('ec-b-danger')
  expect(errorToast).toHaveTextContent('Study group not found.')
})

test('creating a group posts the trimmed name and opens its page', async () => {
  const created = group(10, 'Strings', [marina.id])
  const { calls } = renderGroups(marina, {
    'GET /api/study-groups': { status: 200, body: [] },
    'POST /api/study-groups': { status: 201, body: created },
  })
  await screen.findByRole('heading', { name: labels.empty.title })
  fireEvent.click(screen.getByRole('button', { name: labels.create }))
  const dialog = screen.getByRole('dialog', { name: ptBR.dialogs.createGroup.title })
  fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: '  Strings ' } })
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.createGroup.confirm }))

  expect(await screen.findByTestId('location')).toHaveTextContent('/grupos/10')
  const [, init] = calls('POST /api/study-groups')[0]
  expect(JSON.parse(String(init?.body))).toEqual({ name: 'Strings' })
  expect(await screen.findByText(ptBR.toasts.groupCreated)).toBeInTheDocument()
})

test('a create error stays inline in the dialog', async () => {
  renderGroups(marina, {
    'GET /api/study-groups': { status: 200, body: [] },
    'POST /api/study-groups': { status: 400, body: { title: 'One or more validation errors occurred.' } },
  })
  await screen.findByRole('heading', { name: labels.empty.title })
  fireEvent.click(screen.getByRole('button', { name: labels.create }))
  const dialog = screen.getByRole('dialog', { name: ptBR.dialogs.createGroup.title })
  fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Strings' } })
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.createGroup.confirm }))

  expect(await within(dialog).findByRole('alert')).toHaveTextContent('One or more validation errors occurred.')
  expect(screen.queryByTestId('location')).toBeNull()
})

test('no groups shows the empty state with zero counts', async () => {
  renderGroups(marina, { 'GET /api/study-groups': { status: 200, body: [] } })
  expect(await screen.findByRole('heading', { name: labels.empty.title })).toBeInTheDocument()
  expect(screen.getByText(labels.empty.text)).toBeInTheDocument()
  expect(allTab(0)).toBeInTheDocument()
  expect(mineTab(0)).toBeInTheDocument()
})

test('a list error shows the API detail and retries', async () => {
  const { calls } = renderGroups(marina, {
    'GET /api/study-groups': [
      { status: 500, body: { title: 'Erro', detail: 'Banco fora do ar' } },
      { status: 200, body: [geometry] },
    ],
  })
  expect(await screen.findByText('Banco fora do ar')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: ptBR.states.error.retry }))
  expect(await screen.findByRole('link', { name: geometry.name })).toBeInTheDocument()
  await waitFor(() => expect(calls('GET /api/study-groups')).toHaveLength(2))
})
