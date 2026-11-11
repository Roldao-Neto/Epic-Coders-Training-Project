import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import type { Role } from '@/api/types'
import { RequireSession } from '@/auth/RequireSession'
import { AppShell } from '@/components/AppShell'
import { LoadingList } from '@/components/LoadingList'
import { PageState } from '@/components/PageState'
import { ToasterProvider } from '@/components/Toaster'
import { LoginPage } from '@/pages/LoginPage'

const ModerationPage = lazy(() =>
  import('@/pages/ModerationPage').then((module) => ({ default: module.ModerationPage })),
)
const MyProfilePage = lazy(() =>
  import('@/pages/MyProfilePage').then((module) => ({ default: module.MyProfilePage })),
)
const QuestionDetailPage = lazy(() =>
  import('@/pages/QuestionDetailPage').then((module) => ({ default: module.QuestionDetailPage })),
)
const QuestionFormPage = lazy(() =>
  import('@/pages/QuestionFormPage').then((module) => ({ default: module.QuestionFormPage })),
)
const QuestionsPage = lazy(() =>
  import('@/pages/QuestionsPage').then((module) => ({ default: module.QuestionsPage })),
)
const RoadmapDetailPage = lazy(() =>
  import('@/pages/RoadmapDetailPage').then((module) => ({ default: module.RoadmapDetailPage })),
)
const RoadmapsPage = lazy(() =>
  import('@/pages/RoadmapsPage').then((module) => ({ default: module.RoadmapsPage })),
)
const StudyGroupDetailPage = lazy(() =>
  import('@/pages/StudyGroupDetailPage').then((module) => ({ default: module.StudyGroupDetailPage })),
)
const StudyGroupsPage = lazy(() =>
  import('@/pages/StudyGroupsPage').then((module) => ({ default: module.StudyGroupsPage })),
)
const TeamDetailPage = lazy(() =>
  import('@/pages/TeamDetailPage').then((module) => ({ default: module.TeamDetailPage })),
)
const UserProfilePage = lazy(() =>
  import('@/pages/UserProfilePage').then((module) => ({ default: module.UserProfilePage })),
)
const VideoUploadPage = lazy(() =>
  import('@/pages/VideoUploadPage').then((module) => ({ default: module.VideoUploadPage })),
)
const VideoEditPage = lazy(() =>
  import('@/pages/VideoEditPage').then((module) => ({ default: module.VideoEditPage })),
)
const VideoPage = lazy(() => import('@/pages/VideoPage').then((module) => ({ default: module.VideoPage })))
const TeamsPage = lazy(() => import('@/pages/TeamsPage').then((module) => ({ default: module.TeamsPage })))

const queryClient = new QueryClient()

const userOnly: Role[] = ['user']
const adminOnly: Role[] = ['admin']

function guarded(page: ReactNode, roles?: Role[]) {
  return <RequireSession roles={roles}>{page}</RequireSession>
}

export function AppRoutes() {
  return (
    <Suspense fallback={<LoadingList />}>
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route element={<AppShell />}>
          <Route path="/trilhas" element={<RoadmapsPage />} />
          <Route path="/trilhas/enviar" element={guarded(<VideoUploadPage />)} />
          <Route path="/trilhas/:id" element={<RoadmapDetailPage />} />
          <Route path="/videos/:id" element={guarded(<VideoPage />)} />
          <Route path="/videos/:id/editar" element={guarded(<VideoEditPage />)} />
          <Route path="/questoes" element={guarded(<QuestionsPage />)} />
          <Route path="/questoes/nova" element={guarded(<QuestionFormPage />)} />
          <Route path="/questoes/:id" element={guarded(<QuestionDetailPage />)} />
          <Route path="/questoes/:id/editar" element={guarded(<QuestionFormPage />)} />
          <Route path="/times" element={guarded(<TeamsPage />)} />
          <Route path="/times/:id" element={guarded(<TeamDetailPage />)} />
          <Route path="/grupos" element={guarded(<StudyGroupsPage />)} />
          <Route path="/grupos/:id" element={guarded(<StudyGroupDetailPage />)} />
          <Route path="/perfil" element={guarded(<MyProfilePage />, userOnly)} />
          <Route path="/perfil/:id" element={guarded(<UserProfilePage />)} />
          <Route path="/moderacao" element={guarded(<ModerationPage />, adminOnly)} />
          <Route path="*" element={<PageState headingLevel={1} variant="notFound" />} />
        </Route>
      </Routes>
    </Suspense>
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
