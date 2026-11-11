import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { ApiError } from '@/api/http'
import type { RoadmapInput } from '@/api/types'
import { RoadmapDialog, roadmapTitleMaxLength } from '@/components/RoadmapDialog'
import { newRoadmapInput } from '@/components/roadmapInput'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.dialogs.roadmap

function renderDialog(
  roadmap: RoadmapInput = newRoadmapInput(null, 3),
  props: { editing?: boolean; error?: unknown } = {},
) {
  const onSubmit = vi.fn()
  render(<RoadmapDialog open onOpenChange={() => {}} roadmap={roadmap} onSubmit={onSubmit} {...props} />)
  const dialog = screen.getByRole('dialog')
  const title = within(dialog).getByRole('textbox', { name: labels.titleLabel })
  const openAccess = within(dialog).getByRole('checkbox', { name: labels.openAccess })
  return { dialog, title, openAccess, onSubmit }
}

function confirm(dialog: HTMLElement, label: string) {
  fireEvent.click(within(dialog).getByRole('button', { name: label }))
}

test('creating a root roadmap sends the trimmed title with the fixed placement', async () => {
  const { dialog, title, openAccess, onSubmit } = renderDialog()
  expect(dialog).toHaveAccessibleName(labels.createTitle)
  expect(title).toHaveFocus()
  expect(openAccess).not.toBeChecked()
  expect(openAccess.closest('label')).toHaveClass('ec-check')
  fireEvent.change(title, { target: { value: '  Grafos  ' } })
  fireEvent.click(openAccess)
  confirm(dialog, labels.createConfirm)
  await waitFor(() =>
    expect(onSubmit).toHaveBeenCalledWith({ title: 'Grafos', isOpenAccess: true, parentId: null, position: 3 }),
  )
})

test('a child roadmap is titled as a subtrilha and keeps its parent', async () => {
  const { dialog, title, onSubmit } = renderDialog(newRoadmapInput(7, 0))
  expect(dialog).toHaveAccessibleName(labels.createChildTitle)
  fireEvent.change(title, { target: { value: 'Caminhos mínimos' } })
  confirm(dialog, labels.createChildConfirm)
  await waitFor(() =>
    expect(onSubmit).toHaveBeenCalledWith({
      title: 'Caminhos mínimos',
      isOpenAccess: false,
      parentId: 7,
      position: 0,
    }),
  )
})

test('editing starts from the current fields and keeps parent and position', async () => {
  const roadmap = { title: 'Grafos', isOpenAccess: true, parentId: 2, position: 4 }
  const { dialog, title, openAccess, onSubmit } = renderDialog(roadmap, { editing: true })
  expect(dialog).toHaveAccessibleName(labels.editTitle)
  expect(title).toHaveValue('Grafos')
  expect(openAccess).toBeChecked()
  fireEvent.click(openAccess)
  confirm(dialog, labels.editConfirm)
  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ ...roadmap, isOpenAccess: false }))
})

test('a blank title shows the required message linked to the input', async () => {
  const { dialog, title, onSubmit } = renderDialog()
  fireEvent.change(title, { target: { value: '   ' } })
  confirm(dialog, labels.createConfirm)
  await waitFor(() => expect(title).toHaveAttribute('aria-invalid', 'true'))
  expect(title).toHaveAccessibleDescription(
    `${ptBR.dialogs.nameHint(roadmapTitleMaxLength)} ${ptBR.dialogs.validation.titleRequired}`,
  )
  expect(onSubmit).not.toHaveBeenCalled()
})

test('a title over the backend limit is rejected, exactly the limit is accepted', async () => {
  const { dialog, title, onSubmit } = renderDialog()
  fireEvent.change(title, { target: { value: 'a'.repeat(roadmapTitleMaxLength + 1) } })
  confirm(dialog, labels.createConfirm)
  expect(await screen.findByText(ptBR.dialogs.validation.nameTooLong(roadmapTitleMaxLength))).toBeInTheDocument()
  expect(onSubmit).not.toHaveBeenCalled()
  fireEvent.change(title, { target: { value: 'a'.repeat(roadmapTitleMaxLength) } })
  confirm(dialog, labels.createConfirm)
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
})

test('shows the API error inline', () => {
  const { dialog } = renderDialog(newRoadmapInput(null, 0), {
    error: new ApiError(400, 'Bad Request', 'Parent roadmap not found.'),
  })
  expect(within(dialog).getByRole('alert')).toHaveTextContent('Parent roadmap not found.')
})
