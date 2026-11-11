import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState, type RefObject } from 'react'
import { ApiError } from '@/api/http'
import { AppFrameContext } from '@/components/AppFrame'
import { Modal } from '@/components/Modal'
import { ptBR } from '@/i18n/pt-BR'

type HarnessProps = {
  onSubmit?: () => void
  destructive?: boolean
  pending?: boolean
  confirmDisabled?: boolean
  error?: unknown
  frame?: HTMLElement | null
  returnFocus?: RefObject<HTMLElement | null>
}

function Harness({ onSubmit = () => {}, frame = null, ...props }: HarnessProps) {
  const [open, setOpen] = useState(false)
  return (
    <AppFrameContext value={{ frame, setTopbar: () => {} }}>
      <button type="button" onClick={() => setOpen(true)}>
        abrir
      </button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Dissolver o time “Bit a Bit”?"
        description="Os 3 membros ficam sem time."
        confirmLabel="Dissolver time"
        icon="trash"
        confirmIcon="trash"
        onSubmit={onSubmit}
        {...props}
      >
        <input aria-label="nome" />
      </Modal>
    </AppFrameContext>
  )
}

function openModal(props: HarnessProps = {}) {
  render(<Harness {...props} />)
  const trigger = screen.getByRole('button', { name: 'abrir' })
  trigger.focus()
  fireEvent.click(trigger)
  return { trigger, dialog: screen.getByRole('dialog', { name: 'Dissolver o time “Bit a Bit”?' }) }
}

test('renders a modal dialog named by the title and described by the consequence', () => {
  const { dialog } = openModal()
  expect(dialog).toHaveClass('ec-dialog')
  expect(dialog).toHaveAttribute('aria-modal', 'true')
  expect(dialog).toHaveAccessibleDescription('Os 3 membros ficam sem time.')
  expect(dialog.parentElement).toHaveClass('ec-scrim', 'ec-scrim--cover')
  expect(within(dialog).getByRole('heading', { level: 2 })).toHaveClass('ec-dialog__title')
  expect(within(dialog).getByRole('textbox', { name: 'nome' })).toHaveFocus()
})

test('portals into the app frame', () => {
  const frame = document.createElement('div')
  document.body.append(frame)
  const { dialog } = openModal({ frame })
  expect(frame).toContainElement(dialog)
  frame.remove()
})

test('Escape closes the dialog and focus returns to the trigger', async () => {
  const { trigger, dialog } = openModal()
  fireEvent.keyDown(dialog, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(trigger).toHaveFocus()
})

test('a connected returnFocus target wins over the trigger on close', async () => {
  const target = document.createElement('h2')
  target.tabIndex = -1
  document.body.append(target)
  const { dialog } = openModal({ returnFocus: { current: target } })
  fireEvent.keyDown(dialog, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(target).toHaveFocus()
  target.remove()
})

test('Cancelar closes the dialog without submitting', async () => {
  const onSubmit = vi.fn()
  const { trigger, dialog } = openModal({ onSubmit })
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.cancel }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(onSubmit).not.toHaveBeenCalled()
  expect(trigger).toHaveFocus()
})

test('the confirm button submits', () => {
  const onSubmit = vi.fn()
  const { dialog } = openModal({ onSubmit })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Dissolver time' }))
  expect(onSubmit).toHaveBeenCalledTimes(1)
})

test('destructive dialogs show the head icon and a danger confirm', () => {
  const { dialog } = openModal({ destructive: true })
  expect(dialog.querySelector('.ec-dialog__icon')).not.toBeNull()
  const confirm = within(dialog).getByRole('button', { name: 'Dissolver time' })
  expect(confirm).toHaveClass('ec-btn', 'ec-btn--danger')
  expect(within(dialog).getByRole('button', { name: ptBR.dialogs.cancel })).toHaveClass('ec-btn--secondary')
})

test('other dialogs have no head icon and a primary confirm', () => {
  const { dialog } = openModal()
  expect(dialog.querySelector('.ec-dialog__icon')).toBeNull()
  expect(within(dialog).getByRole('button', { name: 'Dissolver time' })).toHaveClass('ec-btn--primary')
})

test('pending keeps the label, spins the loader and ignores submit and Escape', () => {
  const onSubmit = vi.fn()
  const { dialog } = openModal({ onSubmit, pending: true })
  const confirm = within(dialog).getByRole('button', { name: 'Dissolver time' })
  expect(confirm).toHaveAttribute('aria-busy', 'true')
  expect(confirm.querySelector('.ec-icon--spin')).not.toBeNull()
  fireEvent.click(confirm)
  fireEvent.keyDown(dialog, { key: 'Escape' })
  expect(onSubmit).not.toHaveBeenCalled()
  expect(screen.getByRole('dialog')).toBeInTheDocument()
})

test('a disabled confirm does not submit', () => {
  const onSubmit = vi.fn()
  const { dialog } = openModal({ onSubmit, confirmDisabled: true })
  const confirm = within(dialog).getByRole('button', { name: 'Dissolver time' })
  expect(confirm).toBeDisabled()
  fireEvent.submit(confirm.closest('form')!)
  expect(onSubmit).not.toHaveBeenCalled()
})

test('an error renders an inline danger alert with the API detail', () => {
  const { dialog } = openModal({ error: new ApiError(409, 'Conflict', 'Team is full.') })
  const alert = within(dialog).getByRole('alert')
  expect(alert).toHaveClass('ec-alert', 'ec-b-danger')
  expect(alert).toHaveTextContent('Team is full.')
})

test('an error without detail falls back to the title', () => {
  const { dialog } = openModal({ error: new ApiError(400, 'One or more validation errors occurred.', null) })
  expect(within(dialog).getByRole('alert')).toHaveTextContent('One or more validation errors occurred.')
})

test('a dialog without description has no aria-describedby', () => {
  render(
    <Modal open onOpenChange={() => {}} title="Criar time" confirmLabel="Criar time" onSubmit={() => {}} />,
  )
  expect(screen.getByRole('dialog', { name: 'Criar time' })).not.toHaveAttribute('aria-describedby')
})
