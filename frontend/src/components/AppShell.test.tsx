import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Link, Route, Routes, useLocation } from 'react-router'
import { useTopbar } from '@/components/AppFrame'
import { AppShell } from '@/components/AppShell'
import { initialsOf } from '@/components/userName'
import { ptBR } from '@/i18n/pt-BR'
import { mockFetch } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'

const user = { id: 1, username: 'marinaalves', email: 'marina@example.com', role: 'user', githubName: 'Marina Alves' }
const admin = { id: 2, username: 'cmenezes', email: 'carlos@example.com', role: 'admin', githubName: 'Prof. Carlos Menezes' }
const sessionOf = (body: unknown) => ({ 'GET /api/auth/me': { status: 200, body } })
const anonymous = { 'GET /api/auth/me': { status: 401, body: { title: 'Unauthorized' } } }

function LandingPath() {
  const location = useLocation()
  return <p data-testid="landed">{location.pathname + location.search}</p>
}

function renderShell(entry: string) {
  return renderWithProviders(
    <Routes>
      <Route path="/" element={<LandingPath />} />
      <Route element={<AppShell />}>
        <Route path="*" element={<p>page</p>} />
      </Route>
    </Routes>,
    { initialEntries: [entry] },
  )
}

async function navs() {
  await screen.findAllByRole('link', { name: ptBR.nav.questions })
  const [sidebarNav, bottomNav] = screen.getAllByRole('navigation', { name: ptBR.nav.label })
  return { sidebarNav, bottomNav }
}

function linkNames(nav: HTMLElement) {
  return within(nav).getAllByRole('link').map((link) => link.textContent)
}

test('a user sees the student items, short labels on the bottom nav', async () => {
  mockFetch(sessionOf(user))
  renderShell('/trilhas')
  const { sidebarNav, bottomNav } = await navs()
  expect(linkNames(sidebarNav)).toEqual(['Trilhas', 'Questões', 'Times', 'Grupos de estudo', 'Meu perfil'])
  expect(linkNames(bottomNav)).toEqual(['Trilhas', 'Questões', 'Times', 'Grupos', 'Perfil'])
  expect(within(sidebarNav).getByRole('link', { name: ptBR.nav.teams })).toHaveAttribute('href', '/times')
  expect(within(bottomNav).queryByRole('button')).toBeNull()
  expect(screen.queryByText(ptBR.nav.admin)).toBeNull()
})

test('an admin sees moderation, the badge and a menu button on the bottom nav', async () => {
  mockFetch(sessionOf(admin))
  renderShell('/moderacao')
  const { sidebarNav, bottomNav } = await navs()
  expect(linkNames(sidebarNav)).toEqual(['Trilhas', 'Questões', 'Moderação'])
  expect(linkNames(bottomNav)).toEqual(['Trilhas', 'Questões', 'Moderação'])
  expect(screen.getByText(ptBR.nav.admin)).toHaveClass('ec-badge', 'ec-b-brand')
  const menuButton = within(bottomNav).getByRole('button', { name: ptBR.nav.menu })
  expect(menuButton).toHaveAttribute('aria-haspopup', 'dialog')
  expect(menuButton).toHaveAttribute('aria-expanded', 'false')
  fireEvent.click(menuButton)
  const drawer = await screen.findByRole('dialog', { name: ptBR.nav.menu })
  expect(menuButton).toHaveAttribute('aria-expanded', 'true')
  expect(menuButton).toHaveAttribute('aria-controls', drawer.id)
})

test('the active route is marked with aria-current on both navs', async () => {
  mockFetch(sessionOf(user))
  renderShell('/times/7')
  const { sidebarNav, bottomNav } = await navs()
  expect(within(sidebarNav).getByRole('link', { name: ptBR.nav.teams })).toHaveAttribute('aria-current', 'page')
  expect(within(bottomNav).getByRole('link', { name: ptBR.nav.teams })).toHaveAttribute('aria-current', 'page')
  expect(within(sidebarNav).getByRole('link', { name: ptBR.nav.roadmaps })).not.toHaveAttribute('aria-current')
})

test('a visitor gets login links with returnUrl and a sign in button', async () => {
  mockFetch(anonymous)
  renderShell('/trilhas?pagina=2')
  const { sidebarNav } = await navs()
  expect(within(sidebarNav).getByRole('link', { name: ptBR.nav.roadmaps })).toHaveAttribute('href', '/trilhas')
  expect(within(sidebarNav).getByRole('link', { name: ptBR.nav.questions })).toHaveAttribute(
    'href',
    `/?returnUrl=${encodeURIComponent('/questoes')}`,
  )
  expect(within(sidebarNav).getByRole('link', { name: ptBR.nav.profile })).toHaveAttribute(
    'href',
    `/?returnUrl=${encodeURIComponent('/perfil')}`,
  )
  expect(screen.getByRole('link', { name: ptBR.login.signIn })).toHaveAttribute(
    'href',
    `/api/auth/login?returnUrl=${encodeURIComponent('/trilhas?pagina=2')}`,
  )
  expect(screen.queryByRole('button', { name: ptBR.nav.logout })).toBeNull()
})

test('the user block shows initials, name and handle', async () => {
  mockFetch(sessionOf(user))
  renderShell('/trilhas')
  expect(await screen.findByText('Marina Alves')).toBeInTheDocument()
  expect(screen.getByText('@marinaalves')).toHaveClass('ec-mono')
  const avatar = screen.getByText('MA')
  expect(avatar).toHaveClass('ec-avatar')
  expect(avatar).toHaveAttribute('aria-hidden', 'true')
})

test('the display name falls back to the username', async () => {
  mockFetch(sessionOf({ ...user, githubName: null }))
  renderShell('/trilhas')
  expect(await screen.findByText('marinaalves')).toBeInTheDocument()
  expect(screen.getByText('MA')).toHaveClass('ec-avatar')
})

test.each([
  ['Marina Alves', 'MA'],
  ['Prof. Carlos Menezes', 'CM'],
  ['ana', 'AN'],
  ['Ana Maria Souza', 'AS'],
])('initials of %s are %s', (name, initials) => {
  expect(initialsOf(name)).toBe(initials)
})

test('logout calls the API and lands on the login page', async () => {
  const { calls } = mockFetch({ ...sessionOf(user), 'POST /api/auth/logout': { status: 204 } })
  renderShell('/trilhas')
  fireEvent.click(await screen.findByRole('button', { name: ptBR.nav.logout }))
  expect(await screen.findByTestId('landed')).toHaveTextContent(/^\/$/)
  await waitFor(() => expect(calls('POST /api/auth/logout')).toHaveLength(1))
})

function DetailPage() {
  useTopbar({ title: 'Segfault Sem Fim', backTo: '/times' })
  return <Link to="/trilhas">leave</Link>
}

test('a page calling useTopbar swaps the topbar to a back link and title until it unmounts', async () => {
  mockFetch(sessionOf(user))
  const { container } = renderWithProviders(
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/times/7" element={<DetailPage />} />
        <Route path="*" element={<p>page</p>} />
      </Route>
    </Routes>,
    { initialEntries: ['/times/7'] },
  )
  const topbar = container.querySelector<HTMLElement>('.ec-topbar')!
  const back = await within(topbar).findByRole('link', { name: ptBR.breadcrumbs.back })
  expect(back).toHaveAttribute('href', '/times')
  expect(back).toHaveClass('ec-btn', 'ec-btn--ghost', 'ec-btn--icon')
  expect(within(topbar).getByText('Segfault Sem Fim')).toHaveClass('ec-grow', 'ec-trunc')
  expect(topbar.querySelector('.ec-logo__mark')).toBeNull()

  fireEvent.click(screen.getByRole('link', { name: 'leave' }))
  await waitFor(() => expect(within(topbar).queryByRole('link', { name: ptBR.breadcrumbs.back })).toBeNull())
  expect(within(topbar).getByText(ptBR.appName)).toBeInTheDocument()
  expect(topbar.querySelector('.ec-logo__mark')).not.toBeNull()
})

function TitleOnlyPage() {
  useTopbar({ title: ptBR.profile.title })
  return <p>profile</p>
}

test('a title-only topbar override keeps the logo and has no back link', async () => {
  mockFetch(sessionOf(user))
  const { container } = renderWithProviders(
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/perfil" element={<TitleOnlyPage />} />
      </Route>
    </Routes>,
    { initialEntries: ['/perfil'] },
  )
  const topbar = container.querySelector<HTMLElement>('.ec-topbar')!
  expect(await within(topbar).findByText(ptBR.profile.title)).toHaveClass('ec-grow', 'ec-trunc')
  expect(topbar.querySelector('.ec-logo__mark')).not.toBeNull()
  expect(within(topbar).queryByRole('link', { name: ptBR.breadcrumbs.back })).toBeNull()
})

test("another user's profile does not mark Meu perfil as current", async () => {
  mockFetch(sessionOf(user))
  renderShell('/perfil/5')
  const { sidebarNav, bottomNav } = await navs()
  expect(within(sidebarNav).getByRole('link', { name: ptBR.nav.profile })).not.toHaveAttribute('aria-current')
  expect(within(bottomNav).getByRole('link', { name: ptBR.nav.profileShort })).not.toHaveAttribute('aria-current')
})

test('Meu perfil is current on /perfil', async () => {
  mockFetch(sessionOf(user))
  renderShell('/perfil')
  const { sidebarNav } = await navs()
  expect(within(sidebarNav).getByRole('link', { name: ptBR.nav.profile })).toHaveAttribute('aria-current', 'page')
})
