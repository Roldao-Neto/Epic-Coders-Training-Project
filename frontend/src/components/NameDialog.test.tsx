import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { ApiError } from '@/api/http'
import { NameDialog, nameMaxLength } from '@/components/NameDialog'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.dialogs.createTeam

function renderDialog(props: Partial<Parameters<typeof NameDialog>[0]> = {}) {
  const onSubmit = vi.fn()
  const shownLabels = props.labels ?? labels
  render(<NameDialog open onOpenChange={() => {}} labels={labels} onSubmit={onSubmit} {...props} />)
  const dialog = screen.getByRole('dialog', { name: shownLabels.title })
  const input = within(dialog).getByRole('textbox', { name: shownLabels.label })
  const confirm = within(dialog).getByRole('button', { name: shownLabels.confirm })
  return { dialog, input, confirm, onSubmit }
}

test('shows a labelled input with the length hint and focuses it', () => {
  const { input } = renderDialog()
  expect(input).toHaveClass('ec-input')
  expect(input).toHaveFocus()
  expect(input).toHaveAccessibleDescription(ptBR.dialogs.nameHint(nameMaxLength))
})

test('a blank name shows the required message linked to the input', async () => {
  const { input, confirm, onSubmit } = renderDialog()
  fireEvent.change(input, { target: { value: '   ' } })
  fireEvent.click(confirm)
  await waitFor(() => expect(input).toHaveAttribute('aria-invalid', 'true'))
  expect(input).toHaveAccessibleDescription(
    `${ptBR.dialogs.nameHint(nameMaxLength)} ${ptBR.dialogs.validation.nameRequired}`,
  )
  expect(screen.getByText(ptBR.dialogs.validation.nameRequired)).toHaveClass('ec-error')
  expect(onSubmit).not.toHaveBeenCalled()
})

test('a name over the backend limit is rejected', async () => {
  const { input, confirm, onSubmit } = renderDialog()
  fireEvent.change(input, { target: { value: 'a'.repeat(nameMaxLength + 1) } })
  fireEvent.click(confirm)
  expect(await screen.findByText(ptBR.dialogs.validation.nameTooLong(nameMaxLength))).toBeInTheDocument()
  expect(onSubmit).not.toHaveBeenCalled()
})

test('submits the trimmed name, accepting exactly the limit', async () => {
  const { input, confirm, onSubmit } = renderDialog()
  const longest = 'b'.repeat(nameMaxLength)
  fireEvent.change(input, { target: { value: `  ${longest}  ` } })
  fireEvent.click(confirm)
  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(longest))
  expect(input).not.toHaveAttribute('aria-invalid')
})

test('rename starts from the current name', async () => {
  const { input, confirm, onSubmit } = renderDialog({ labels: ptBR.dialogs.renameTeam, initialName: 'Bit a Bit' })
  expect(input).toHaveValue('Bit a Bit')
  fireEvent.change(input, { target: { value: ' Byte a Byte ' } })
  fireEvent.click(confirm)
  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('Byte a Byte'))
})

test('shows the API error inline', () => {
  const { dialog } = renderDialog({ error: new ApiError(409, 'Conflict', 'You are already in a team.') })
  expect(within(dialog).getByRole('alert')).toHaveTextContent('You are already in a team.')
})
