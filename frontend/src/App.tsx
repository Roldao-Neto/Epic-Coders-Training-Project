import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import type { Role } from '@/api/types'
import { RequireSession } from '@/auth/RequireSession'
import { AppShell } from '@/components/AppShell'
import { PageState } from '@/components/PageState'
import { ToasterProvider } from '@/components/Toaster'
import { ptBR } from '@/i18n/pt-BR'
import { LoginPage } from '@/pages/LoginPage'
import { PlaceholderPage } from '@/pages/PlaceholderPage'
import { StudyGroupDetailPage } from '@/pages/StudyGroupDetailPage'
import { StudyGroupsPage } from '@/pages/StudyGroupsPage'
import { TeamDetailPage } from '@/pages/TeamDetailPage'
import { TeamsPage } from '@/pages/TeamsPage'

const queryClient = new QueryClient()

const userOnly: Role[] = ['user']
const adminOnly: Role[] = ['admin']

function guarded(page: ReactNode, roles?: Role[]) {
  return <RequireSession roles={roles}>{page}</RequireSession>
}

export function AppRoutes() {
  const labels = ptBR.nav
  return (
    <Routes>
      <Route path="/" element={<LoginPage />} />
      <Route element={<AppShell />}>
        <Route path="/trilhas" element={<PlaceholderPage title={labels.roadmaps} />} />
        <Route path="/questoes" element={guarded(<PlaceholderPage title={labels.questions} />)} />
        <Route path="/times" element={guarded(<TeamsPage />)} />
        <Route path="/times/:id" element={guarded(<TeamDetailPage />)} />
        <Route path="/grupos" element={guarded(<StudyGroupsPage />)} />
        <Route path="/grupos/:id" element={guarded(<StudyGroupDetailPage />)} />
        <Route path="/perfil" element={guarded(<PlaceholderPage title={labels.profile} />, userOnly)} />
        <Route path="/moderacao" element={guarded(<PlaceholderPage title={labels.moderation} />, adminOnly)} />
        <Route path="*" element={<PageState variant="notFound" />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToasterProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </ToasterProvider>
    </QueryClientProvider>
  )
}
