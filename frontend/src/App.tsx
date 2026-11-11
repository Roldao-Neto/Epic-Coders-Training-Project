import { ptBR } from '@/i18n/pt-BR'

export default function App() {
  return (
    <main className="min-h-screen grid place-content-center gap-2 text-center">
      <h1 className="text-3xl font-bold">{ptBR.appName}</h1>
      <p>{ptBR.tagline}</p>
    </main>
  )
}
