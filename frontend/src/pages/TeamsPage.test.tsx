import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import type { Me, Team } from '@/api/types'
import { RequireSession } from '@/auth/RequireSession'
import { ptBR } from '@/i18n/pt-BR'
import { TeamsPage } from '@/pages/TeamsPage'
import { mockFetch, type FetchRoutes } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { findToast } from '@/test/toasts'

const labels = ptBR.teams
const marina: Me = { id: 1, username: 'marinaalves', email: 'marina@example.com', role: 'user', githubName: null }
const thiago: Me = { id: 9, username: 'thiagokato', email: 'thiago@example.com', role: 'user', githubName: null }
const admin: Me = { id: 50, username: 'prof', email: 'prof@example.com', role: 'admin', githubName: null }

const team = (id: number, name: string, memberIds: number[]): Team => ({
  id,
  name,
  creationDate: '2026-03-02T12:00:00Z',
  creatorId: memberIds[0],
  managerId: memberIds[0],
  members: memberIds.map((memberId) => ({ id: memberId, username: `user${memberId}` })),
})

const segfault = team(1, 'Segfault Sem Fim', [1, 2, 3])
const bitABit = team(2, 'Bit a Bit', [4, 5])
const overflow = team(3, 'Overflow Positivo', [6, 7, 8])

function TeamLocation() {
  return <p data-testid="location">{useLocation().pathname}</p>
}

function renderTeams(session: Me, routes: FetchRoutes) {
  const fetchResult = mockFetch({ 'GET /api/auth/me': { status: 200, body: session }, ...routes })
  const rendered = renderWithProviders(
    <Routes>
      <Route
        path="/times"
        element={
          <RequireSession>
            <TeamsPage />
          </RequireSession>
        }
      />
      <Route path="/times/:id" element={<TeamLocation />} />
    </Routes>,
    { initialEntries: ['/times'] },
  )
  return { ...fetchResult, ...rendered }
}

async function findCard(name: string) {
  const link = await screen.findByRole('link', { name })
  expect(link).toHaveAttribute('href', expect.stringMatching(/^\/times\/\d+$/))
  return link.closest('li') as HTMLElement
}

test('a member sees one h1, the alert, the member badge and a disabled create button', async () => {
  renderTeams(marina, { 'GET /api/teams': { status: 200, body: [segfault, bitABit] } })
  const ownCard = await findCard(segfault.name)

  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(screen.getByRole('heading', { level: 1, name: labels.title })).toBeInTheDocument()
  expect(within(ownCard).getByText(labels.yours)).toHaveClass('ec-badge', 'ec-b-success')
  expect(within(ownCard).getByText(labels.memberCount(3, 3))).toBeInTheDocument()

  const alert = screen.getByRole('note')
  expect(alert).toHaveTextContent(`${labels.alreadyInTeamBefore}${segfault.name}${labels.alreadyInTeamAfter}`)
  const create = screen.getByRole('button', { name: labels.create })
  expect(create).toBeDisabled()
  expect(create).toHaveAccessibleDescription(alert.textContent ?? '')

  const otherCard = await findCard(bitABit.name)
  expect(within(otherCard).queryByRole('button')).toBeNull()
})

test('a user without a team can join a team with a free slot, not a full one', async () => {
  renderTeams(thiago, { 'GET /api/teams': { status: 200, body: [bitABit, overflow] } })
  const freeCard = await findCard(bitABit.name)
  const fullCard = await findCard(overflow.name)

  expect(within(freeCard).getByRole('button', { name: labels.join })).toBeEnabled()
  expect(within(freeCard).getAllByText(ptBR.members.freeSlot)).toHaveLength(1)
  expect(within(freeCard).getByText(labels.memberCount(2, 3))).toBeInTheDocument()
  expect(within(fullCard).getByRole('button', { name: labels.full })).toBeDisabled()
  expect(screen.queryByRole('note')).toBeNull()
  expect(screen.getByRole('button', { name: labels.create })).toBeEnabled()
})

test('an admin sees no create, join or full actions', async () => {
  renderTeams(admin, { 'GET /api/teams': { status: 200, body: [bitABit, overflow] } })
  await findCard(bitABit.name)
  expect(screen.queryByRole('button')).toBeNull()
})

test('joining calls the API, updates the card and shows a toast', async () => {
  const joined = { ...bitABit, members: [...bitABit.members, { id: thiago.id, username: thiago.username }] }
  const { calls } = renderTeams(thiago, {
    'GET /api/teams': { status: 200, body: [bitABit] },
    'POST /api/teams/2/members': { status: 200, body: joined },
  })
  const card = await findCard(bitABit.name)
  fireEvent.click(within(card).getByRole('button', { name: labels.join }))

  expect(await within(card).findByText(labels.yours)).toBeInTheDocument()
  expect(within(card).getByText(thiago.username)).toBeInTheDocument()
  expect(await screen.findByText(ptBR.toasts.teamJoined)).toBeInTheDocument()
  expect(calls('POST /api/teams/2/members')).toHaveLength(1)
  expect(screen.getByRole('note')).toHaveTextContent(bitABit.name)
})

test('a join conflict shows an error toast and refreshes the list', async () => {
  const filled = { ...bitABit, members: [...bitABit.members, { id: 6, username: 'user6' }] }
  renderTeams(thiago, {
    'GET /api/teams': [
      { status: 200, body: [bitABit] },
      { status: 200, body: [filled] },
    ],
    'POST /api/teams/2/members': { status: 409, body: { title: 'Conflict', detail: 'The team is full.' } },
  })
  const card = await findCard(bitABit.name)
  fireEvent.click(within(card).getByRole('button', { name: labels.join }))

  const errorToast = await findToast(ptBR.toasts.joinFailed)
  expect(errorToast).toHaveClass('ec-b-danger')
  expect(errorToast).toHaveTextContent('The team is full.')
  expect(await within(card).findByRole('button', { name: labels.full })).toBeDisabled()
})

test('creating a team posts the trimmed name and opens its page', async () => {
  const created = team(10, 'Byte a Byte', [thiago.id])
  const { calls } = renderTeams(thiago, {
    'GET /api/teams': { status: 200, body: [] },
    'POST /api/teams': { status: 201, body: created },
  })
  await screen.findByRole('heading', { name: labels.empty.title })
  fireEvent.click(screen.getByRole('button', { name: labels.create }))
  const dialog = screen.getByRole('dialog', { name: ptBR.dialogs.createTeam.title })
  fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: '  Byte a Byte ' } })
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.createTeam.confirm }))

  expect(await screen.findByTestId('location')).toHaveTextContent('/times/10')
  const [, init] = calls('POST /api/teams')[0]
  expect(JSON.parse(String(init?.body))).toEqual({ name: 'Byte a Byte' })
  expect(await screen.findByText(ptBR.toasts.teamCreated)).toBeInTheDocument()
})

test('a create conflict stays inline in the dialog', async () => {
  renderTeams(thiago, {
    'GET /api/teams': { status: 200, body: [] },
    'POST /api/teams': { status: 409, body: { title: 'Conflict', detail: 'You are already in a team.' } },
  })
  await screen.findByRole('heading', { name: labels.empty.title })
  fireEvent.click(screen.getByRole('button', { name: labels.create }))
  const dialog = screen.getByRole('dialog', { name: ptBR.dialogs.createTeam.title })
  fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Byte a Byte' } })
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.createTeam.confirm }))

  expect(await within(dialog).findByRole('alert')).toHaveTextContent('You are already in a team.')
  expect(screen.queryByTestId('location')).toBeNull()
})

test('no teams shows the empty state', async () => {
  renderTeams(thiago, { 'GET /api/teams': { status: 200, body: [] } })
  expect(await screen.findByRole('heading', { name: labels.empty.title })).toBeInTheDocument()
  expect(screen.getByText(labels.empty.text)).toBeInTheDocument()
})

test('a list error shows the API detail and retries', async () => {
  const { calls } = renderTeams(thiago, {
    'GET /api/teams': [
      { status: 500, body: { title: 'Erro', detail: 'Banco fora do ar' } },
      { status: 200, body: [bitABit] },
    ],
  })
  expect(await screen.findByText('Banco fora do ar')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: ptBR.states.error.retry }))
  expect(await screen.findByRole('link', { name: bitABit.name })).toBeInTheDocument()
  await waitFor(() => expect(calls('GET /api/teams')).toHaveLength(2))
})
