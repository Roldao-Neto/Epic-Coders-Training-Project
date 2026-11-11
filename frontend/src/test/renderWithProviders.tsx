import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { ToasterProvider } from '@/components/Toaster'

type ProviderOptions = { initialEntries?: string[] }

export function createTestQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
}

export function renderWithProviders(ui: ReactElement, { initialEntries = ['/'] }: ProviderOptions = {}) {
  const queryClient = createTestQueryClient()
  const result = render(
    <QueryClientProvider client={queryClient}>
      <ToasterProvider>
        <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
      </ToasterProvider>
    </QueryClientProvider>,
  )
  return { ...result, queryClient }
}
