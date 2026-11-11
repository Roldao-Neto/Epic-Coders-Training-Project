import { createContext, useContext, useEffect } from 'react'

export type TopbarOverride = { title: string; backTo?: string }

type AppFrameValue = {
  frame: HTMLElement | null
  setTopbar: (topbar: TopbarOverride | null) => void
}

export const AppFrameContext = createContext<AppFrameValue>({ frame: null, setTopbar: () => {} })

export function useAppFrame(): HTMLElement | null {
  return useContext(AppFrameContext).frame
}

export function useTopbar({ title, backTo }: TopbarOverride) {
  const { setTopbar } = useContext(AppFrameContext)
  useEffect(() => {
    setTopbar({ title, backTo })
  }, [setTopbar, title, backTo])
  useEffect(() => () => setTopbar(null), [setTopbar])
}
