import { createContext, useContext } from 'react'

export type ToastApi = {
  success: (title: string, message?: string) => void
  error: (title: string, apiError: unknown) => void
}

export const ToastContext = createContext<ToastApi | null>(null)

export const ToastFrameContext = createContext<(frame: HTMLElement | null) => void>(() => {})

export function useToast(): ToastApi {
  const toast = useContext(ToastContext)
  if (!toast) throw new Error('useToast must be used inside ToasterProvider')
  return toast
}

export function useToastFrame() {
  return useContext(ToastFrameContext)
}
