import { fireEvent, screen } from '@testing-library/react'
import { ApiError } from '@/api/http'
import type { Me } from '@/api/types'
import { mockFetch } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { sessionQueryKey, useLogout, useSession } from './session'

const user: Me = { id: 7, username: 'ada', email: 'ada@example.com', role: 'user', githubName: 'Ada Lovelace' }
const admin: Me = { id: 1, username: 'prof', email: 'prof@example.com', role: 'admin', githubName: null }

function SessionProbe() {
  const session = useSession()
  const logoutMutation = useLogout()
  if (session.isPending) return <p>loading</p>
  if (session.isError) return <p>error {session.error instanceof ApiError ? session.error.status : ''}</p>
  return (
    <>
      <p>{session.data ? `${session.data.role} ${session.data.username}` : 'anonymous'}</p>
      <button onClick={() => logoutMutation.mutate()}>logout</button>
    </>
  )
}

test('reads a user session', async () => {
  mockFetch({ 'GET /api/auth/me': { status: 200, body: user } })
  renderWithProviders(<SessionProbe />)
  expect(await screen.findByText('user ada')).toBeInTheDocument()
})

test('reads an admin session', async () => {
  mockFetch({ 'GET /api/auth/me': { status: 200, body: admin } })
  renderWithProviders(<SessionProbe />)
  expect(await screen.findByText('admin prof')).toBeInTheDocument()
})

test('a 401 means anonymous', async () => {
  mockFetch({ 'GET /api/auth/me': { status: 401, body: { title: 'Unauthorized' } } })
  const { queryClient } = renderWithProviders(<SessionProbe />)
  expect(await screen.findByText('anonymous')).toBeInTheDocument()
  expect(queryClient.getQueryData(sessionQueryKey)).toBeNull()
})

test('a 500 surfaces as a query error', async () => {
  mockFetch({ 'GET /api/auth/me': { status: 500, body: { title: 'Internal Server Error' } } })
  renderWithProviders(<SessionProbe />)
  expect(await screen.findByText('error 500')).toBeInTheDocument()
})

test('logout clears the session', async () => {
  const { calls } = mockFetch({
    'GET /api/auth/me': { status: 200, body: user },
    'POST /api/auth/logout': { status: 204 },
  })
  renderWithProviders(<SessionProbe />)

  fireEvent.click(await screen.findByRole('button', { name: 'logout' }))

  expect(await screen.findByText('anonymous')).toBeInTheDocument()
  expect(calls('POST /api/auth/logout')).toHaveLength(1)
})

test('a 401 on logout still clears the session', async () => {
  mockFetch({
    'GET /api/auth/me': { status: 200, body: user },
    'POST /api/auth/logout': { status: 401, body: { title: 'Unauthorized' } },
  })
  renderWithProviders(<SessionProbe />)

  fireEvent.click(await screen.findByRole('button', { name: 'logout' }))

  expect(await screen.findByText('anonymous')).toBeInTheDocument()
})
