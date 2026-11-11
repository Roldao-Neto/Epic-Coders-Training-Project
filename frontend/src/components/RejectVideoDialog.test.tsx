import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { ApiError } from '@/api/http'
import { RejectVideoDialog, rejectionReasonMaxLength } from '@/components/RejectVideoDialog'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.dialogs.rejectVideo
const videoTitle = 'Detecção de ciclos'

function Opener({ onReject, error }: { onReject: (reason: string) => void; error?: unknown }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Rejeitar
      </button>
      <RejectVideoDialog open={open} onOpenChange={setOpen} videoTitle={videoTitle} onReject={onReject} error={error} />
    </>
  )
}

function renderDialog(error?: unknown) {
  const onReject = vi.fn()
  render(<Opener onReject={onReject} error={error} />)
  const opener = screen.getByRole('button', { name: 'Rejeitar' })
  opener.focus()
  fireEvent.click(opener)
  const dialog = screen.getByRole('dialog', { name: labels.title(videoTitle) })
  const reason = within(dialog).getByRole('textbox', { name: labels.reasonLabel })
  const confirm = () => fireEvent.click(within(dialog).getByRole('button', { name: labels.confirm }))
  return { dialog, reason, confirm, onReject }
}

test('is a destructive dialog with the consequence and the reason hint', () => {
  const { dialog, reason } = renderDialog()
  expect(dialog).toHaveAccessibleDescription(`${labels.textBefore}${labels.textStrong}${labels.textAfter}`)
  expect(within(dialog).getByText(labels.textStrong).tagName).toBe('STRONG')
  expect(dialog.querySelector('.ec-dialog__icon')).not.toBeNull()
  expect(within(dialog).getByRole('button', { name: labels.confirm })).toHaveClass('ec-btn--danger')
  expect(reason).toHaveClass('ec-textarea')
  expect(reason).toHaveAccessibleDescription(labels.reasonHint)
})

test('a blank reason is required and blocks the rejection', async () => {
  const { reason, confirm, onReject } = renderDialog()
  fireEvent.change(reason, { target: { value: '   ' } })
  confirm()
  await waitFor(() => expect(reason).toHaveAttribute('aria-invalid', 'true'))
  expect(reason).toHaveAccessibleDescription(`${labels.reasonHint} ${labels.validation.required}`)
  expect(onReject).not.toHaveBeenCalled()
})

test('a reason over the backend limit is rejected, exactly the limit is accepted', async () => {
  const { reason, confirm, onReject } = renderDialog()
  fireEvent.change(reason, { target: { value: 'a'.repeat(rejectionReasonMaxLength + 1) } })
  confirm()
  expect(await screen.findByText(labels.validation.tooLong(rejectionReasonMaxLength))).toBeInTheDocument()
  expect(onReject).not.toHaveBeenCalled()
  fireEvent.change(reason, { target: { value: 'a'.repeat(rejectionReasonMaxLength) } })
  confirm()
  await waitFor(() => expect(onReject).toHaveBeenCalledTimes(1))
})

test('sends the trimmed reason', async () => {
  const { reason, confirm, onReject } = renderDialog()
  fireEvent.change(reason, { target: { value: '  Áudio inaudível a partir de 03:10.  ' } })
  confirm()
  await waitFor(() => expect(onReject).toHaveBeenCalledWith('Áudio inaudível a partir de 03:10.'))
})

test('Escape closes the dialog and returns focus to the opener', async () => {
  const { dialog } = renderDialog()
  fireEvent.keyDown(dialog, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(screen.getByRole('button', { name: 'Rejeitar' })).toHaveFocus()
})

test('shows the API error inline', () => {
  const { dialog } = renderDialog(new ApiError(409, 'Conflict', 'The video is already Rejected.'))
  expect(within(dialog).getByRole('alert')).toHaveTextContent('The video is already Rejected.')
})
