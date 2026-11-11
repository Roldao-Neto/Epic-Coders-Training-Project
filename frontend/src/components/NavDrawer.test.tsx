import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useEffect, useState } from 'react'
import { Route, Routes } from 'react-router'
import { AppFrameContext } from '@/components/AppFrame'
import { AppShell } from '@/components/AppShell'
import { NavDrawer } from '@/components/NavDrawer'
import { useToast } from '@/components/useToast'
import { ptBR } from '@/i18n/pt-BR'
import { mockFetch } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { findToast } from '@/test/toasts'

const user = { id: 1, username: 'marinaalves', email: 'marina@example.com', role: 'user', githubName: 'Marina Alves' }

function renderShell() {
  mockFetch({ 'GET /api/auth/me': { status: 200, body: user } })
  return renderWithProviders(
    <Routes>
      <Route element={<AppShell />}>
        <Route path="*" element={<p>page</p>} />
      </Route>
    </Routes>,
    { initialEntries: ['/trilhas'] },
  )
}

async function openDrawer() {
  await screen.findByText('Marina Alves')
  const trigger = screen.getByRole('button', { name: ptBR.nav.openMenu })
  trigger.focus()
  fireEvent.click(trigger)
  const drawer = await screen.findByRole('dialog', { name: ptBR.nav.menu })
  return { trigger, drawer }
}

test('the menu button opens the drawer inside the frame with the full navigation', async () => {
  const { container } = renderShell()
  const { drawer } = await openDrawer()
  expect(drawer).toHaveClass('ec-drawer', 'is-open')
  expect(drawer.parentElement).toBe(container.querySelector('.ec-frame'))
  const nav = within(drawer).getByRole('navigation', { name: ptBR.nav.label })
  expect(within(nav).getAllByRole('link')).toHaveLength(5)
  expect(within(drawer).getByRole('button', { name: ptBR.nav.logout })).toBeInTheDocument()
})

test('Escape closes the drawer and focus returns to the trigger', async () => {
  renderShell()
  const { trigger, drawer } = await openDrawer()
  expect(trigger).toHaveAttribute('aria-haspopup', 'dialog')
  expect(trigger).toHaveAttribute('aria-expanded', 'true')
  expect(trigger).toHaveAttribute('aria-controls', drawer.id)
  fireEvent.keyDown(drawer, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(trigger).toHaveFocus()
  expect(trigger).toHaveAttribute('aria-expanded', 'false')
})

test('the close button and the scrim close the drawer', async () => {
  renderShell()
  const first = await openDrawer()
  fireEvent.click(within(first.drawer).getByRole('button', { name: ptBR.nav.closeMenu }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

  const second = await openDrawer()
  fireEvent.click(within(second.drawer).getByRole('navigation'))
  expect(screen.getByRole('dialog')).toBeInTheDocument()
  fireEvent.click(second.drawer)
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

test('clicking a nav item navigates and closes the drawer', async () => {
  renderShell()
  const { drawer } = await openDrawer()
  const teams = within(drawer).getByRole('link', { name: ptBR.nav.teams })
  fireEvent.click(teams)
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  const [sidebarNav] = screen.getAllByRole('navigation', { name: ptBR.nav.label })
  expect(within(sidebarNav).getByRole('link', { name: ptBR.nav.teams })).toHaveAttribute('aria-current', 'page')
})

test('the drawer portals into the frame element given by AppFrameContext', async () => {
  const frame = document.createElement('div')
  document.body.append(frame)
  renderWithProviders(
    <AppFrameContext value={{ frame, setTopbar: () => {} }}>
      <NavDrawer open onClose={() => {}} returnFocusTo={null} items={[]} session={null} />
    </AppFrameContext>,
  )
  const drawer = await screen.findByRole('dialog', { name: ptBR.nav.menu })
  expect(drawer.parentElement).toBe(frame)
  frame.remove()
})

function DrawerWithToastWhileOpen() {
  const [open, setOpen] = useState(true)
  const toast = useToast()
  useEffect(() => toast.success(ptBR.toasts.attemptRecorded), [toast])
  return <NavDrawer open={open} onClose={() => setOpen(false)} returnFocusTo={null} items={[]} session={null} />
}

test('Escape closes the drawer while a toast that appeared after it is visible', async () => {
  renderWithProviders(<DrawerWithToastWhileOpen />)
  const drawer = await screen.findByRole('dialog', { name: ptBR.nav.menu })
  await findToast(ptBR.toasts.attemptRecorded)
  fireEvent.keyDown(within(drawer).getByRole('button', { name: ptBR.nav.closeMenu }), { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(screen.getByText(ptBR.toasts.attemptRecorded)).toBeInTheDocument()
})
