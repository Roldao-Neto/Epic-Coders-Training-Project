import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { ApiError } from '@/api/http'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.dialogs.removeComment

function renderDialog(props: { pending?: boolean; error?: unknown } = {}) {
  const onConfirm = vi.fn()
  const onOpenChange = vi.fn()
  render(
    <ConfirmDialog
      open
      onOpenChange={onOpenChange}
      title={labels.title}
      consequence={labels.text}
      confirmLabel={labels.confirm}
      onConfirm={onConfirm}
      {...props}
    />,
  )
  const dialog = screen.getByRole('dialog', { name: labels.title })
  return { dialog, onConfirm, onOpenChange }
}

test('is a destructive dialog with icon, question title and consequence', () => {
  const { dialog } = renderDialog()
  expect(dialog).toHaveAccessibleDescription(labels.text)
  expect(dialog.querySelector('.ec-dialog__icon')).not.toBeNull()
  expect(within(dialog).getByRole('button', { name: labels.confirm })).toHaveClass('ec-btn--danger')
})

test('confirm calls onConfirm once and cancel closes', async () => {
  const { dialog, onConfirm, onOpenChange } = renderDialog()
  fireEvent.click(within(dialog).getByRole('button', { name: labels.confirm }))
  await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1))
  fireEvent.click(within(dialog).getByRole('button', { name: ptBR.dialogs.cancel }))
  expect(onOpenChange).toHaveBeenCalledWith(false)
})

test('pending ignores confirm and errors show inline', () => {
  const error = new ApiError(403, 'Forbidden', 'Only the author or an admin can delete a comment.')
  const { dialog, onConfirm } = renderDialog({ pending: true, error })
  const confirm = within(dialog).getByRole('button', { name: labels.confirm })
  expect(confirm).toHaveAttribute('aria-busy', 'true')
  fireEvent.click(confirm)
  expect(onConfirm).not.toHaveBeenCalled()
  expect(within(dialog).getByRole('alert')).toHaveTextContent('Only the author or an admin can delete a comment.')
})
