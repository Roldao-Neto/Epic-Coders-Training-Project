import { useState } from 'react'

export type Reorderable = { id: number; position: number }

export type ReorderMove = { id: number; index: number }

export type ReorderChange<T> = { item: T; position: number }

export type Reorder<T extends Reorderable> = {
  items: T[]
  moveUp: (id: number) => void
  moveDown: (id: number) => void
  moveTo: (from: number, to: number) => void
  isDirty: boolean
  reset: () => void
  changed: () => ReorderChange<T>[]
  lastMove: ReorderMove | null
}

type LocalOrder<T> = { source: T[]; items: T[]; lastMove: ReorderMove | null }

export function useReorder<T extends Reorderable>(source: T[]): Reorder<T> {
  const [local, setLocal] = useState<LocalOrder<T> | null>(null)
  const current = local?.source === source ? local : null
  const items = current?.items ?? source

  function moveTo(from: number, to: number) {
    const target = Math.max(0, Math.min(to, items.length - 1))
    const moving = items[from]
    if (moving === undefined || target === from) return
    const reordered = items.filter((_, index) => index !== from)
    reordered.splice(target, 0, moving)
    setLocal({ source, items: reordered, lastMove: { id: moving.id, index: target } })
  }

  function moveBy(id: number, offset: number) {
    const from = items.findIndex((item) => item.id === id)
    if (from >= 0) moveTo(from, from + offset)
  }

  return {
    items,
    moveUp: (id) => moveBy(id, -1),
    moveDown: (id) => moveBy(id, 1),
    moveTo,
    isDirty: items.some((item, index) => item !== source[index]),
    reset: () => setLocal(null),
    changed: () =>
      items.flatMap((item, index) => (item.position === index ? [] : [{ item, position: index }])),
    lastMove: current?.lastMove ?? null,
  }
}
