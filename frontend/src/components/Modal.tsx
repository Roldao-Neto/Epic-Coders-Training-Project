import * as Dialog from '@radix-ui/react-dialog'
import { useRef, type FormEvent, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { apiErrorMessage } from '@/api/http'
import { useAppFrame } from '@/components/AppFrame'
import { gap } from '@/components/gap'
import { Icon, type IconName } from '@/components/Icon'
import { ptBR } from '@/i18n/pt-BR'

type ModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: ReactNode
  confirmLabel: string
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  destructive?: boolean
  icon?: IconName
  confirmIcon?: IconName
  confirmDisabled?: boolean
  pending?: boolean
  error?: unknown
  returnFocus?: RefObject<HTMLElement | null>
  children?: ReactNode
}

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onSubmit,
  destructive = false,
  icon,
  confirmIcon,
  confirmDisabled = false,
  pending = false,
  error,
  returnFocus,
  children,
}: ModalProps) {
  const frame = useAppFrame()
  const opener = useRef<HTMLElement | null>(null)
  const errorText = error ? apiErrorMessage(error) : undefined

  function changeOpen(isOpen: boolean) {
    if (!isOpen && pending) return
    onOpenChange(isOpen)
  }

  function rememberOpener() {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
  }

  function focusOpener(event: Event) {
    const target = returnFocus?.current ?? opener.current
    if (!target?.isConnected) return
    event.preventDefault()
    target.focus()
  }

  function closeOnEscape(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') changeOpen(false)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || confirmDisabled) return
    onSubmit(event)
  }

  const withoutDescription = description === undefined ? { 'aria-describedby': undefined } : {}
  const confirmTone = destructive ? 'ec-btn--danger' : 'ec-btn--primary'
  const shownConfirmIcon = pending ? 'loader' : confirmIcon

  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <Dialog.Portal container={frame}>
        <Dialog.Overlay className="ec-scrim ec-scrim--cover">
          <Dialog.Content
            className="ec-dialog"
            aria-modal="true"
            onOpenAutoFocus={rememberOpener}
            onCloseAutoFocus={focusOpener}
            onKeyDown={closeOnEscape}
            {...withoutDescription}
          >
            <form noValidate onSubmit={submit}>
              <div className="ec-dialog__head">
                {destructive && icon && (
                  <span className="ec-dialog__icon">
                    <Icon name={icon} />
                  </span>
                )}
                <Dialog.Title className="ec-dialog__title">{title}</Dialog.Title>
              </div>
              <div className="ec-dialog__body ec-stack" style={gap(12)}>
                {description !== undefined && <Dialog.Description>{description}</Dialog.Description>}
                {children}
                {errorText && (
                  <div className="ec-alert ec-b-danger" role="alert">
                    <Icon name="alertCircle" />
                    <div className="ec-alert__msg">{errorText}</div>
                  </div>
                )}
              </div>
              <div className="ec-dialog__foot">
                <Dialog.Close className="ec-btn ec-btn--secondary" type="button" disabled={pending}>
                  <span>{ptBR.dialogs.cancel}</span>
                </Dialog.Close>
                <button
                  className={`ec-btn ${confirmTone}`}
                  type="submit"
                  aria-busy={pending || undefined}
                  disabled={confirmDisabled}
                >
                  {shownConfirmIcon && <Icon name={shownConfirmIcon} spin={pending} />}
                  <span>{confirmLabel}</span>
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
