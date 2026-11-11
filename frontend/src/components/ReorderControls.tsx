import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { gap } from '@/components/gap'
import { Icon } from '@/components/Icon'
import type { Reorder, Reorderable } from '@/components/useReorder'
import { ptBR } from '@/i18n/pt-BR'

type Direction = 'up' | 'down'

export function ReorderHandle() {
  return (
    <span className="ec-handle" aria-hidden="true">
      <Icon name="grip" />
    </span>
  )
}

type ReorderControlsProps<T extends Reorderable> = { reorder: Reorder<T>; id: number; children?: ReactNode }

export function ReorderControls<T extends Reorderable>({ reorder, id, children }: ReorderControlsProps<T>) {
  const upButton = useRef<HTMLButtonElement>(null)
  const downButton = useRef<HTMLButtonElement>(null)
  const refocus = useRef<Direction | null>(null)
  const index = reorder.items.findIndex((item) => item.id === id)
  const isFirst = index <= 0
  const isLast = index === reorder.items.length - 1

  useLayoutEffect(() => {
    const direction = refocus.current
    if (direction === null) return
    refocus.current = null
    const pressed = direction === 'up' ? upButton.current : downButton.current
    const opposite = direction === 'up' ? downButton.current : upButton.current
    if (pressed && !pressed.disabled) pressed.focus()
    else opposite?.focus()
  })

  function move(direction: Direction) {
    refocus.current = direction
    if (direction === 'up') reorder.moveUp(id)
    else reorder.moveDown(id)
  }

  return (
    <div className="ec-row" style={gap(4)}>
      <button
        ref={upButton}
        className="ec-btn ec-btn--ghost ec-btn--sm ec-btn--icon"
        type="button"
        aria-label={ptBR.reorder.moveUp}
        disabled={isFirst}
        onClick={() => move('up')}
      >
        <Icon name="arrowUp" />
      </button>
      <button
        ref={downButton}
        className="ec-btn ec-btn--ghost ec-btn--sm ec-btn--icon"
        type="button"
        aria-label={ptBR.reorder.moveDown}
        disabled={isLast}
        onClick={() => move('down')}
      >
        <Icon name="arrowDown" />
      </button>
      {children}
    </div>
  )
}

type ReorderAnnouncerProps<T extends Reorderable & { title: string }> = {
  reorder: Reorder<T>
  describe: (title: string, position: number) => string
}

export function ReorderAnnouncer<T extends Reorderable & { title: string }>({
  reorder,
  describe,
}: ReorderAnnouncerProps<T>) {
  const { lastMove } = reorder
  const moved = lastMove && reorder.items.find((item) => item.id === lastMove.id)
  return (
    <p className="ec-sr" aria-live="polite">
      {moved && lastMove ? describe(moved.title, lastMove.index + 1) : ''}
    </p>
  )
}
