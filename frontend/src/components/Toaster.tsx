import * as Toast from '@radix-ui/react-toast'
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { apiErrorMessage } from '@/api/http'
import { Icon } from '@/components/Icon'
import { ToastContext, ToastFrameContext, type ToastApi } from '@/components/useToast'
import { ptBR } from '@/i18n/pt-BR'

const successDurationMs = 6000

const isInsideDialog = (target: EventTarget | null) =>
  target instanceof Element && target.closest('[role="dialog"]') !== null

type ToastTone = 'success' | 'danger'

type ToastItem = { id: number; tone: ToastTone; title: string; message?: string }

export function ToasterProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const [frame, setFrame] = useState<HTMLElement | null>(null)
  const nextId = useRef(0)

  const show = useCallback((toast: Omit<ToastItem, 'id'>) => {
    nextId.current += 1
    const id = nextId.current
    setToasts((current) => [...current, { ...toast, id }])
  }, [])

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const api = useMemo<ToastApi>(
    () => ({
      success: (title, message) => show({ tone: 'success', title, message }),
      error: (title, apiError) => show({ tone: 'danger', title, message: apiErrorMessage(apiError) }),
    }),
    [show],
  )

  const viewport = <Toast.Viewport className="app-toast-viewport" label={ptBR.toasts.viewportLabel} />

  return (
    <ToastContext value={api}>
      <ToastFrameContext value={setFrame}>
        <Toast.Provider label={ptBR.toasts.label} duration={successDurationMs}>
          {children}
          {toasts.map((toast) => (
            <ToastCard key={toast.id} toast={toast} onDismiss={dismiss} />
          ))}
          {frame ? createPortal(viewport, frame) : viewport}
        </Toast.Provider>
      </ToastFrameContext>
    </ToastContext>
  )
}

function ToastCard({ toast, onDismiss }: { toast: ToastItem; onDismiss: (id: number) => void }) {
  const isError = toast.tone === 'danger'
  return (
    <Toast.Root
      className="app-toast"
      type={isError ? 'foreground' : 'background'}
      duration={isError ? Infinity : successDurationMs}
      onEscapeKeyDown={(event) => {
        if (isInsideDialog(event.target)) event.preventDefault()
      }}
      onOpenChange={(open) => {
        if (!open) onDismiss(toast.id)
      }}
    >
      <div className={`ec-toast ec-b-${toast.tone}`}>
        <span className="ec-toast__icon">
          <Icon name={isError ? 'alertCircle' : 'accepted'} />
        </span>
        <div className="ec-grow">
          <Toast.Title className="ec-toast__title">{toast.title}</Toast.Title>
          {toast.message && <Toast.Description className="ec-toast__msg">{toast.message}</Toast.Description>}
        </div>
        <Toast.Close className="ec-btn ec-btn--ghost ec-btn--sm ec-btn--icon" aria-label={ptBR.toasts.close}>
          <Icon name="close" />
        </Toast.Close>
      </div>
    </Toast.Root>
  )
}
