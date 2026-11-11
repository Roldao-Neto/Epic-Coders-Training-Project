import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { TransferManagerDialog } from '@/components/TransferManagerDialog'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.dialogs.transfer
const members = [
  { id: 1, username: 'marinaalves' },
  { id: 2, username: 'rafasouza' },
  { id: 3, username: 'liviat' },
]

function renderDialog() {
  const onSubmit = vi.fn()
  render(
    <TransferManagerDialog
      open
      onOpenChange={() => {}}
      description={labels.teamText}
      members={members}
      managerId={1}
      onSubmit={onSubmit}
    />,
  )
  const dialog = screen.getByRole('dialog', { name: labels.title })
  const select = within(dialog).getByRole('combobox', { name: labels.label })
  const confirm = within(dialog).getByRole('button', { name: labels.confirm })
  return { dialog, select, confirm, onSubmit }
}

test('lists every member but the current manager in a design select', () => {
  const { dialog, select } = renderDialog()
  expect(dialog).toHaveAccessibleDescription(labels.teamText)
  expect(select).toHaveClass('ec-select')
  expect(select.parentElement).toHaveClass('ec-select-wrap')
  const options = within(select).getAllByRole('option')
  expect(options.map((option) => option.textContent)).toEqual([labels.placeholder, 'rafasouza', 'liviat'])
  expect(options[0]).toBeDisabled()
})

test('submitting without a choice shows the required message', async () => {
  const { select, confirm, onSubmit } = renderDialog()
  fireEvent.click(confirm)
  await waitFor(() => expect(select).toHaveAttribute('aria-invalid', 'true'))
  expect(select).toHaveAccessibleDescription(ptBR.dialogs.validation.managerRequired)
  expect(onSubmit).not.toHaveBeenCalled()
})

test('submits the chosen member id as a number', async () => {
  const { select, confirm, onSubmit } = renderDialog()
  fireEvent.change(select, { target: { value: '3' } })
  fireEvent.click(confirm)
  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(3))
})
