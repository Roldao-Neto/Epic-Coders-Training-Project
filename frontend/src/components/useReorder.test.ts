import { act, renderHook } from '@testing-library/react'
import { useReorder } from '@/components/useReorder'

const fundamentals = { id: 1, title: 'Fundamentos', position: 0 }
const structures = { id: 2, title: 'Estruturas', position: 1 }
const graphs = { id: 3, title: 'Grafos', position: 2 }
const source = [fundamentals, structures, graphs]

function renderReorder(items = source) {
  return renderHook(({ items: current }) => useReorder(current), { initialProps: { items } })
}

test('starts in the source order and clean', () => {
  const { result } = renderReorder()
  expect(result.current.items).toEqual(source)
  expect(result.current.isDirty).toBe(false)
  expect(result.current.changed()).toEqual([])
  expect(result.current.lastMove).toBeNull()
})

test('moveUp and moveDown swap neighbours and record the move', () => {
  const { result } = renderReorder()
  act(() => result.current.moveUp(graphs.id))
  expect(result.current.items).toEqual([fundamentals, graphs, structures])
  expect(result.current.isDirty).toBe(true)
  expect(result.current.lastMove).toEqual({ id: graphs.id, index: 1 })
  act(() => result.current.moveDown(fundamentals.id))
  expect(result.current.items).toEqual([graphs, fundamentals, structures])
})

test('moves past the ends are ignored', () => {
  const { result } = renderReorder()
  act(() => result.current.moveUp(fundamentals.id))
  act(() => result.current.moveDown(graphs.id))
  expect(result.current.items).toEqual(source)
  expect(result.current.isDirty).toBe(false)
})

test('moveTo places the item at the target index', () => {
  const { result } = renderReorder()
  act(() => result.current.moveTo(0, 2))
  expect(result.current.items).toEqual([structures, graphs, fundamentals])
  expect(result.current.lastMove).toEqual({ id: fundamentals.id, index: 2 })
})

test('changed lists only items whose index differs from their position', () => {
  const { result } = renderReorder()
  act(() => result.current.moveUp(graphs.id))
  expect(result.current.changed()).toEqual([
    { item: graphs, position: 1 },
    { item: structures, position: 2 },
  ])
})

test('changed closes gaps left by hidden items so the saved order holds', () => {
  const gapped = [
    { ...fundamentals, position: 0 },
    { ...structures, position: 5 },
    { ...graphs, position: 9 },
  ]
  const { result } = renderReorder(gapped)
  act(() => result.current.moveUp(gapped[2].id))
  expect(result.current.changed().map(({ item, position }) => [item.id, position])).toEqual([
    [graphs.id, 1],
    [structures.id, 2],
  ])
})

test('moving back to the original order is clean again', () => {
  const { result } = renderReorder()
  act(() => result.current.moveUp(graphs.id))
  act(() => result.current.moveDown(graphs.id))
  expect(result.current.isDirty).toBe(false)
})

test('reset restores the source order', () => {
  const { result } = renderReorder()
  act(() => result.current.moveTo(2, 0))
  act(() => result.current.reset())
  expect(result.current.items).toEqual(source)
  expect(result.current.lastMove).toBeNull()
})

test('new source items replace the local order', () => {
  const { result, rerender } = renderReorder()
  act(() => result.current.moveUp(graphs.id))
  const saved = [
    { ...fundamentals, position: 0 },
    { ...graphs, position: 1 },
    { ...structures, position: 2 },
  ]
  rerender({ items: saved })
  expect(result.current.items).toEqual(saved)
  expect(result.current.isDirty).toBe(false)
})
