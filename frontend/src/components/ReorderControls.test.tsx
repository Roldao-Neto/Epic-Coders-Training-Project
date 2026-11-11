import { fireEvent, render, screen, within } from '@testing-library/react'
import { ReorderAnnouncer, ReorderControls, ReorderHandle } from '@/components/ReorderControls'
import { useDragRows } from '@/components/useDragRows'
import { useReorder } from '@/components/useReorder'
import { ptBR } from '@/i18n/pt-BR'

const source = [
  { id: 1, title: 'Fundamentos', position: 0 },
  { id: 2, title: 'Estruturas', position: 1 },
  { id: 3, title: 'Grafos', position: 2 },
]

function ReorderList() {
  const reorder = useReorder(source)
  const dragRow = useDragRows(reorder)
  return (
    <>
      <ol>
        {reorder.items.map((item, index) => (
          <li key={item.id} aria-label={item.title} {...dragRow(index)}>
            <ReorderHandle />
            <span>{item.title}</span>
            <ReorderControls reorder={reorder} id={item.id} />
          </li>
        ))}
      </ol>
      <ReorderAnnouncer reorder={reorder} describe={ptBR.reorder.movedRoadmap} />
    </>
  )
}

function rowTitles() {
  return screen.getAllByRole('listitem').map((row) => row.getAttribute('aria-label'))
}

function row(title: string) {
  return screen.getByRole('listitem', { name: title })
}

function button(title: string, label: string) {
  return within(row(title)).getByRole('button', { name: label })
}

test('the handle is a decorative grip', () => {
  render(<ReorderList />)
  const handle = row('Fundamentos').querySelector('.ec-handle')
  expect(handle).toHaveAttribute('aria-hidden', 'true')
  expect(handle?.querySelector('svg')).not.toBeNull()
})

test('the move buttons are disabled at the ends', () => {
  render(<ReorderList />)
  expect(button('Fundamentos', ptBR.reorder.moveUp)).toBeDisabled()
  expect(button('Fundamentos', ptBR.reorder.moveDown)).toBeEnabled()
  expect(button('Grafos', ptBR.reorder.moveUp)).toBeEnabled()
  expect(button('Grafos', ptBR.reorder.moveDown)).toBeDisabled()
})

test('the buttons move the row and announce the new position', () => {
  render(<ReorderList />)
  const announcer = document.querySelector('[aria-live="polite"]')
  expect(announcer).toHaveClass('ec-sr')
  expect(announcer).toBeEmptyDOMElement()
  fireEvent.click(button('Grafos', ptBR.reorder.moveUp))
  expect(rowTitles()).toEqual(['Fundamentos', 'Grafos', 'Estruturas'])
  expect(announcer).toHaveTextContent('Grafos movida para a posição 2')
  fireEvent.click(button('Fundamentos', ptBR.reorder.moveDown))
  expect(rowTitles()).toEqual(['Grafos', 'Fundamentos', 'Estruturas'])
  expect(announcer).toHaveTextContent('Fundamentos movida para a posição 2')
})

test('focus stays on the pressed button, or moves to the other one at an end', () => {
  render(<ReorderList />)
  const down = button('Estruturas', ptBR.reorder.moveDown)
  down.focus()
  fireEvent.click(down)
  expect(button('Estruturas', ptBR.reorder.moveUp)).toHaveFocus()
  const up = button('Estruturas', ptBR.reorder.moveUp)
  fireEvent.click(up)
  expect(up).toHaveFocus()
})

test('dropping a dragged row moves it to the drop target', () => {
  render(<ReorderList />)
  const dragged = row('Fundamentos')
  expect(dragged).toHaveAttribute('draggable', 'true')
  fireEvent.dragStart(dragged)
  const target = row('Grafos')
  fireEvent.dragOver(target)
  fireEvent.drop(target)
  expect(rowTitles()).toEqual(['Estruturas', 'Grafos', 'Fundamentos'])
  expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent('Fundamentos movida para a posição 3')
})

test('a drop without a drag from the list changes nothing', () => {
  render(<ReorderList />)
  fireEvent.drop(row('Grafos'))
  expect(rowTitles()).toEqual(['Fundamentos', 'Estruturas', 'Grafos'])
})
