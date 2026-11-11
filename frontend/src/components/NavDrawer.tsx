import * as Dialog from '@radix-ui/react-dialog'
import type { KeyboardEvent, MouseEvent } from 'react'
import type { Me } from '@/api/types'
import type { NavItem } from '@/components/navigation'
import { useAppFrame } from '@/components/AppFrame'
import { Sidebar } from '@/components/Sidebar'
import { ptBR } from '@/i18n/pt-BR'

type NavDrawerProps = {
  open: boolean
  onClose: () => void
  returnFocusTo: HTMLElement | null
  items: NavItem[]
  session: Me | null | undefined
}

export const navDrawerId = 'app-nav-drawer'

export function NavDrawer({ open, onClose, returnFocusTo, items, session }: NavDrawerProps) {
  const frame = useAppFrame()

  function closeOnScrimClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) onClose()
  }

  function closeOnEscape(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') onClose()
  }

  function focusTrigger(event: Event) {
    if (!returnFocusTo?.isConnected) return
    event.preventDefault()
    returnFocusTo.focus()
  }

  return (
    <Dialog.Root open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <Dialog.Portal container={frame}>
        <Dialog.Content
          asChild
          id={navDrawerId}
          aria-describedby={undefined}
          onCloseAutoFocus={focusTrigger}
          onKeyDown={closeOnEscape}
        >
          <div className="ec-drawer is-open" onClick={closeOnScrimClick}>
            <Dialog.Title className="ec-sr">{ptBR.nav.menu}</Dialog.Title>
            <Sidebar items={items} session={session} onClose={onClose} />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
