import { useRef, type DragEvent } from 'react'
import type { Reorder, Reorderable } from '@/components/useReorder'

export type DragRowProps = {
  draggable: true
  onDragStart: (event: DragEvent<HTMLElement>) => void
  onDragOver: (event: DragEvent<HTMLElement>) => void
  onDrop: (event: DragEvent<HTMLElement>) => void
  onDragEnd: () => void
}

export function useDragRows<T extends Reorderable>(reorder: Reorder<T>): (index: number) => DragRowProps {
  const dragged = useRef<number | null>(null)
  return (index) => ({
    draggable: true,
    onDragStart: (event) => {
      dragged.current = index
      event.dataTransfer?.setData('text/plain', String(index))
      if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
    },
    onDragOver: (event) => {
      if (dragged.current === null) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
    },
    onDrop: (event) => {
      const from = dragged.current
      if (from === null) return
      event.preventDefault()
      dragged.current = null
      reorder.moveTo(from, index)
    },
    onDragEnd: () => {
      dragged.current = null
    },
  })
}
