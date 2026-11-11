import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { DisbandDialog, type CommunityKind } from '@/components/DisbandDialog'
import { ptBR } from '@/i18n/pt-BR'

function renderDialog(kind: CommunityKind = 'team', memberCount = 3) {
  const onSubmit = vi.fn()
  const labels = kind === 'team' ? ptBR.dialogs.disbandTeam : ptBR.dialogs.disbandGroup
  render(
    <DisbandDialog
      open
      onOpenChange={() => {}}
      kind={kind}
      name="Bit a Bit"
      memberCount={memberCount}
      onSubmit={onSubmit}
    />,
  )
  const dialog = screen.getByRole('dialog', { name: labels.title('Bit a Bit') })
  const input = within(dialog).getByRole('textbox', { name: labels.label })
  const confirm = within(dialog).getByRole('button', { name: labels.confirm })
  return { dialog, input, confirm, onSubmit }
}

test('team dialog states the consequence with the member count and that it is irreversible', () => {
  const { dialog, confirm } = renderDialog('team')
  expect(dialog).toHaveAccessibleDescription(`${ptBR.dialogs.disbandTeam.text(3)} ${ptBR.dialogs.irreversible}`)
  expect(within(dialog).getByText(ptBR.dialogs.irreversible).tagName).toBe('STRONG')
  expect(dialog.querySelector('.ec-dialog__icon')).not.toBeNull()
  expect(confirm).toHaveClass('ec-btn--danger')
})

test('group dialog uses the group texts', () => {
  const { dialog } = renderDialog('group', 5)
  expect(dialog).toHaveAccessibleDescription(`Os 5 membros deixam o grupo. ${ptBR.dialogs.irreversible}`)
})

test('confirm stays disabled until the exact name is typed', async () => {
  const { input, confirm, onSubmit } = renderDialog()
  expect(input).toHaveAttribute('placeholder', 'Bit a Bit')
  expect(confirm).toBeDisabled()
  fireEvent.change(input, { target: { value: 'bit a bit' } })
  expect(confirm).toBeDisabled()
  fireEvent.change(input, { target: { value: 'Bit a Bit' } })
  await waitFor(() => expect(confirm).toBeEnabled())
  fireEvent.click(confirm)
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
})
