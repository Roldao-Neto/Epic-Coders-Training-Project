import { render, screen } from '@testing-library/react'
import App from '@/App'
import { ptBR } from '@/i18n/pt-BR'

test('renders the app name', () => {
  render(<App />)
  expect(screen.getByRole('heading', { name: ptBR.appName })).toBeInTheDocument()
})
