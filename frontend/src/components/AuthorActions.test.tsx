import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { AuthorActions } from '@/components/AuthorActions'
import { ptBR } from '@/i18n/pt-BR'
import { renderWithProviders } from '@/test/renderWithProviders'

const confirmation = { title: 'Remover item?', consequence: 'Some do banco.', confirmLabel: 'Remover item' }

function Harness({ remove }: { remove: () => Promise<void> }) {
  const [shown, setShown] = useState(true)
  return shown ? (
    <AuthorActions
      editTo="/itens/1/editar"
      confirmation={confirmation}
      remove={remove}
      removedQueryKey={['items', 1]}
      onRemoved={() => setShown(false)}
    />
  ) : (
    <p>removed</p>
  )
}

test('Editar links to the edit route and Remover asks before removing', async () => {
  const remove = vi.fn(() => Promise.resolve())
  const { queryClient } = renderWithProviders(<Harness remove={remove} />)
  queryClient.setQueryData(['items', 1], { id: 1 })
  queryClient.setQueryData(['items', 1, 'metrics'], { attempts: 0 })
  queryClient.setQueryData(['items'], [{ id: 1 }])

  expect(screen.getByRole('link', { name: ptBR.authorActions.edit })).toHaveAttribute('href', '/itens/1/editar')
  fireEvent.click(screen.getByRole('button', { name: ptBR.authorActions.remove }))
  const dialog = await screen.findByRole('dialog', { name: confirmation.title })
  expect(remove).not.toHaveBeenCalled()
  fireEvent.click(within(dialog).getByRole('button', { name: confirmation.confirmLabel }))

  expect(await screen.findByText('removed')).toBeInTheDocument()
  expect(remove).toHaveBeenCalledTimes(1)
  await waitFor(() => expect(queryClient.getQueryData(['items', 1])).toBeUndefined())
  expect(queryClient.getQueryData(['items', 1, 'metrics'])).toBeUndefined()
  expect(queryClient.getQueryData(['items'])).toEqual([{ id: 1 }])
})

test('the cache is kept when the dialog is cancelled', async () => {
  const { queryClient, unmount } = renderWithProviders(<Harness remove={() => Promise.resolve()} />)
  queryClient.setQueryData(['items', 1], { id: 1 })

  fireEvent.click(screen.getByRole('button', { name: ptBR.authorActions.remove }))
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: ptBR.dialogs.cancel }))
  unmount()
  expect(queryClient.getQueryData(['items', 1])).toEqual({ id: 1 })
})

test('onEdit renders Editar as a button', () => {
  const onEdit = vi.fn()
  renderWithProviders(
    <AuthorActions
      onEdit={onEdit}
      confirmation={confirmation}
      remove={() => Promise.resolve()}
      removedQueryKey={['items', 1]}
      onRemoved={() => undefined}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: ptBR.authorActions.edit }))
  expect(onEdit).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('link')).toBeNull()
})
