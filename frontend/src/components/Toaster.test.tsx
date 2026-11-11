import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useCallback } from 'react'
import { ApiError } from '@/api/http'
import { ToasterProvider } from '@/components/Toaster'
import { useToast, useToastFrame } from '@/components/useToast'
import { ptBR } from '@/i18n/pt-BR'
import { findToast } from '@/test/toasts'

function Trigger({ show }: { show: (toast: ReturnType<typeof useToast>) => void }) {
  const toast = useToast()
  return (
    <button type="button" onClick={() => show(toast)}>
      show
    </button>
  )
}

function renderToaster(show: (toast: ReturnType<typeof useToast>) => void) {
  render(
    <ToasterProvider>
      <Trigger show={show} />
    </ToasterProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'show' }))
}

afterEach(() => {
  vi.useRealTimers()
})

test('success toast has title, message, the success style and a polite announcement', async () => {
  renderToaster((toast) => toast.success(ptBR.toasts.teamJoined, 'Bit a Bit'))
  const card = await findToast(ptBR.toasts.teamJoined)
  expect(card).toHaveClass('ec-b-success')
  expect(card).not.toHaveAttribute('role')
  expect(card).toHaveTextContent('Bit a Bit')
  const announcement = await screen.findByRole('status')
  expect(announcement).toHaveAttribute('aria-live', 'polite')
  await waitFor(() => expect(announcement).toHaveTextContent(ptBR.toasts.teamJoined))
  expect(announcement).toHaveTextContent('Bit a Bit')
})

test('error toast shows the API detail with an assertive announcement', async () => {
  renderToaster((toast) => toast.error(ptBR.toasts.joinFailed, new ApiError(409, 'Conflict', 'Team is full.')))
  const card = await findToast(ptBR.toasts.joinFailed)
  expect(card).toHaveClass('ec-b-danger')
  expect(card).not.toHaveAttribute('role')
  expect(card).toHaveTextContent('Team is full.')
  const announcement = await screen.findByRole('status')
  expect(announcement).toHaveAttribute('aria-live', 'assertive')
  await waitFor(() => expect(announcement).toHaveTextContent(ptBR.toasts.joinFailed))
  expect(announcement).toHaveTextContent('Team is full.')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('error toast falls back to the API title without a detail', async () => {
  renderToaster((toast) => toast.error(ptBR.toasts.actionFailed, new ApiError(400, 'One or more validation errors occurred.', null)))
  expect(await findToast(ptBR.toasts.actionFailed)).toHaveTextContent('One or more validation errors occurred.')
})

test('close button removes the toast', async () => {
  renderToaster((toast) => toast.error(ptBR.toasts.leaveFailed, new ApiError(409, 'Conflict', 'Manager cannot leave.')))
  await findToast(ptBR.toasts.leaveFailed)
  fireEvent.click(screen.getByRole('button', { name: ptBR.toasts.close }))
  expect(screen.queryByText(ptBR.toasts.leaveFailed)).not.toBeInTheDocument()
})

test('Escape inside a dialog leaves the toast to the dialog, Escape elsewhere closes it', async () => {
  render(
    <ToasterProvider>
      <Trigger show={(toast) => toast.success(ptBR.toasts.commentPublished)} />
      <div role="dialog" aria-label="dialog">
        <button type="button">inside</button>
      </div>
    </ToasterProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'show' }))
  await findToast(ptBR.toasts.commentPublished)

  fireEvent.keyDown(screen.getByRole('button', { name: 'inside' }), { key: 'Escape' })
  expect(screen.getByText(ptBR.toasts.commentPublished)).toBeInTheDocument()

  fireEvent.keyDown(screen.getByRole('button', { name: 'show' }), { key: 'Escape' })
  await waitFor(() => expect(screen.queryByText(ptBR.toasts.commentPublished)).not.toBeInTheDocument())
})

test('success closes after 6 seconds and errors stay open', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  render(
    <ToasterProvider>
      <Trigger
        show={(toast) => {
          toast.success(ptBR.toasts.teamCreated)
          toast.error(ptBR.toasts.actionFailed, new ApiError(409, 'Conflict', 'Already in a team.'))
        }}
      />
    </ToasterProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'show' }))
  await findToast(ptBR.toasts.actionFailed)
  expect(screen.getByText(ptBR.toasts.teamCreated)).toBeInTheDocument()

  act(() => {
    vi.advanceTimersByTime(5900)
  })
  expect(screen.getByText(ptBR.toasts.teamCreated)).toBeInTheDocument()

  act(() => {
    vi.advanceTimersByTime(60_000)
  })
  expect(screen.queryByText(ptBR.toasts.teamCreated)).not.toBeInTheDocument()
  expect(await findToast(ptBR.toasts.actionFailed)).toHaveTextContent('Already in a team.')
})

function Frame() {
  const registerToastFrame = useToastFrame()
  const frameRef = useCallback((element: HTMLDivElement | null) => registerToastFrame(element), [registerToastFrame])
  return (
    <div className="ec-frame" ref={frameRef}>
      <Trigger show={(toast) => toast.success(ptBR.toasts.teamLeft)} />
    </div>
  )
}

test('viewport renders inside the registered frame', async () => {
  const { container } = render(
    <ToasterProvider>
      <Frame />
    </ToasterProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'show' }))
  const toast = await screen.findByText(ptBR.toasts.teamLeft)
  const frame = container.querySelector('.ec-frame')
  expect(frame?.querySelector('.app-toast-viewport')).toContainElement(toast)
  expect(screen.getByRole('region', { name: /Notificações/ })).toBeInTheDocument()
})
