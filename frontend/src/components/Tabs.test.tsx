import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Tabs } from '@/components/Tabs'

const items = [
  { value: 'all', label: 'Todos', count: 3, content: <p>todos os grupos</p> },
  { value: 'mine', label: 'Meus grupos', count: 2, content: <p>meus grupos</p> },
  { value: 'other', label: 'Outros', content: <p>outros grupos</p> },
]

function renderTabs(defaultValue?: string) {
  render(<Tabs label="Filtrar grupos" items={items} defaultValue={defaultValue} />)
  return {
    all: screen.getByRole('tab', { name: 'Todos 3' }),
    mine: screen.getByRole('tab', { name: 'Meus grupos 2' }),
    other: screen.getByRole('tab', { name: 'Outros' }),
  }
}

test('renders the ec-tabs markup with counts and the first tab selected', () => {
  const { all, mine } = renderTabs()

  const tablist = screen.getByRole('tablist', { name: 'Filtrar grupos' })
  expect(tablist).toHaveClass('ec-tabs')
  expect(all).toHaveClass('ec-tab')
  expect(all).toHaveAttribute('aria-selected', 'true')
  expect(mine).toHaveAttribute('aria-selected', 'false')
  expect(mine.querySelector('.ec-count')).toHaveTextContent('2')
  expect(screen.getByRole('tabpanel')).toHaveTextContent('todos os grupos')
})

test('keyboard focus entering the tablist lands on the active tab, the only tab stop', async () => {
  const { all, mine, other } = renderTabs('mine')
  screen.getByRole('tablist').focus()

  await waitFor(() => expect(mine).toHaveFocus())
  expect(mine).toHaveAttribute('tabindex', '0')
  expect(all).toHaveAttribute('tabindex', '-1')
  expect(other).toHaveAttribute('tabindex', '-1')
})

test('arrow keys move between tabs and select them', async () => {
  const { all, mine, other } = renderTabs()
  all.focus()

  fireEvent.keyDown(all, { key: 'ArrowRight' })
  await waitFor(() => expect(mine).toHaveFocus())
  expect(mine).toHaveAttribute('aria-selected', 'true')
  expect(all).toHaveAttribute('tabindex', '-1')
  expect(screen.getByRole('tabpanel')).toHaveTextContent('meus grupos')

  fireEvent.keyDown(mine, { key: 'ArrowLeft' })
  await waitFor(() => expect(all).toHaveFocus())
  fireEvent.keyDown(all, { key: 'ArrowLeft' })
  await waitFor(() => expect(other).toHaveFocus())
  expect(other).toHaveAttribute('aria-selected', 'true')
})

test('pressing a tab selects it', () => {
  const { all, mine } = renderTabs()
  fireEvent.mouseDown(mine)
  expect(mine).toHaveAttribute('aria-selected', 'true')
  expect(all).toHaveAttribute('aria-selected', 'false')
})
