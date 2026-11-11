import { expect, test, type Page } from '@playwright/test'
import { desktop, failOnUnmockedRequests, main, mobile, problem, routeApi } from './apiMock.ts'

type Verdict = 'Accepted' | 'WrongAnswer' | 'TimeLimit' | 'RuntimeError'

type Member = { id: number; username: string }

type Account = Member & {
  role: 'user' | 'admin'
  githubName: string | null
  teamId: number | null
  isBannedFromVideos: boolean
  metrics: Record<string, number>
  solved: { id: number; title: string }[]
  tried: { id: number; title: string; lastVerdict: Verdict | null }[]
}

const emptyMetrics = {
  attempts: 0,
  accepted: 0,
  wrongAnswer: 0,
  timeLimit: 0,
  memoryLimit: 0,
  runtimeError: 0,
  compilationError: 0,
  idlenessLimitExceeded: 0,
  securityViolation: 0,
}

function account(fields: Member & Partial<Account>): Account {
  return {
    role: 'user',
    githubName: null,
    teamId: null,
    isBannedFromVideos: false,
    metrics: emptyMetrics,
    solved: [],
    tried: [],
    ...fields,
  }
}

const ada = account({
  id: 1,
  username: 'ada',
  githubName: 'Ada Lovelace',
  teamId: 10,
  isBannedFromVideos: true,
  metrics: { ...emptyMetrics, attempts: 12, accepted: 3, wrongAnswer: 5, timeLimit: 2, runtimeError: 2 },
  solved: [
    { id: 1, title: 'Soma de prefixos' },
    { id: 2, title: 'Caminho mínimo em grafos' },
  ],
  tried: [
    { id: 3, title: 'Árvore de segmentos', lastVerdict: 'WrongAnswer' },
    { id: 4, title: 'Busca binária', lastVerdict: null },
  ],
})
const bruno = account({
  id: 2,
  username: 'bruno',
  teamId: 10,
  isBannedFromVideos: true,
  metrics: { ...emptyMetrics, attempts: 1, accepted: 1 },
  solved: [{ id: 1, title: 'Soma de prefixos' }],
})
const carla = account({ id: 3, username: 'carla', teamId: 10 })
const admin = account({ id: 9, username: 'coordenacao', role: 'admin', githubName: 'Coordenação' })
const accounts = [ada, bruno, carla]

const team = {
  id: 10,
  name: 'Bit a Bit',
  creationDate: '2026-03-14T12:00:00Z',
  creatorId: bruno.id,
  managerId: bruno.id,
  members: [ada, bruno, carla].map(({ id, username }) => ({ id, username })),
}

function question(id: number, title: string, questionPath: string | null) {
  return {
    id,
    title,
    isExternal: questionPath !== null,
    questionPath: questionPath ?? `/problemas/${id}.pdf`,
    solutionPath: null,
    authorId: bruno.id,
    authorUsername: bruno.username,
    videoSolutionId: null,
    likes: 0,
    dislikes: 0,
  }
}

const questions = [
  question(1, 'Soma de prefixos', null),
  question(2, 'Caminho mínimo em grafos', 'https://codeforces.com/problemset/problem/20/C'),
  question(3, 'Árvore de segmentos', 'https://www.spoj.com/problems/GSS1/'),
  question(4, 'Busca binária', null),
]

function profileOf({ id, username, teamId, isBannedFromVideos, metrics, solved, tried }: Account) {
  return { id, username, creationDate: '2026-01-10T12:00:00Z', teamId, isBannedFromVideos, metrics, solved, tried }
}

failOnUnmockedRequests()

async function mockApi(page: Page, viewer: Account) {
  const session = { id: viewer.id, username: viewer.username, email: `${viewer.username}@example.com`, role: viewer.role, githubName: viewer.githubName }
  const bans = accounts
    .filter((candidate) => candidate.isBannedFromVideos)
    .map(({ id, username }) => ({ id, username, bannedWhen: '2026-10-01T12:00:00Z' }))

  await routeApi(page, ({ route, method, path }) => {
    if (method !== 'GET') return undefined
    if (path === '/api/auth/me') return route.fulfill({ json: session })
    if (path === '/api/questions') return route.fulfill({ json: questions })
    if (path === '/api/teams/10') return route.fulfill({ json: team })
    if (path === '/api/teams/10/metrics') return route.fulfill({ json: ada.metrics })
    if (path === '/api/roadmaps') return route.fulfill({ json: [] })
    if (path === '/api/videos/pending') return route.fulfill({ json: [] })
    if (path === '/api/users/video-bans') return route.fulfill({ json: bans })
    if (path === '/api/users/me') {
      return viewer.role === 'user' ? route.fulfill({ json: profileOf(viewer) }) : problem(route, 404, 'User not found.')
    }

    const userMatch = /^\/api\/users\/(\d+)$/.exec(path)
    if (!userMatch) return undefined
    const user = accounts.find((candidate) => candidate.id === Number(userMatch[1]))
    return user ? route.fulfill({ json: profileOf(user) }) : problem(route, 404, 'User not found.')
  })
}

const sidebarProfileLink = (page: Page) =>
  page.locator('aside.ec-sidebar').getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Meu perfil' })

const uploadBanBadge = (page: Page) => main(page).getByText('Proibido de enviar vídeos')

function profileSection(page: Page, title: string) {
  return main(page).locator('section').filter({ has: page.getByRole('heading', { level: 2, name: title }) })
}

test.describe('profiles at 1440 px', () => {
  test.use({ viewport: desktop })

  test('a banned user with a team sees their own profile', async ({ page }) => {
    await mockApi(page, ada)
    await page.goto('/perfil')

    await expect(sidebarProfileLink(page)).toHaveAttribute('aria-current', 'page')
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Ada Lovelace')
    await expect(main(page).getByText('@ada', { exact: true })).toBeVisible()
    await expect(main(page).getByText('conta criada em 10/01/2026')).toBeVisible()
    await expect(main(page).getByRole('link', { name: 'Time: Bit a Bit' })).toHaveAttribute('href', '/times/10')
    await expect(uploadBanBadge(page)).toBeVisible()

    await expect(main(page).locator('.ec-kpi')).toHaveText(['12Tentativas', '2Resolvidas', '2Só tentadas'])
    const chartRows = main(page).locator('.ec-chart').getByRole('listitem')
    await expect(chartRows).toHaveCount(8)
    await expect(chartRows.nth(1)).toHaveAccessibleName('WA, 5 tentativas, 42%')

    await expect(main(page).getByRole('tab')).toHaveCount(0)
    const solvedRows = profileSection(page, 'Questões resolvidas').getByRole('listitem')
    await expect(solvedRows).toHaveText(['Soma de prefixosAutoralAC — Accepted', 'Caminho mínimo em grafoscodeforces.comAC — Accepted'])
    const triedRows = profileSection(page, 'Questões tentadas').getByRole('listitem')
    await expect(triedRows).toHaveText(['Árvore de segmentosspoj.comWA — Wrong Answer', 'Busca bináriaAutoralTentada'])
    await expect(solvedRows.first().getByRole('link')).toHaveAttribute('href', '/questoes/1')
  })

  test('team member rows open profiles, and the own row lands on Meu perfil', async ({ page }) => {
    await mockApi(page, ada)
    await page.goto('/times/10')

    await main(page).getByRole('link', { name: /bruno/ }).click()

    await expect(page).toHaveURL(/\/perfil\/2$/)
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('bruno')
    await expect(main(page).getByText('@bruno', { exact: true })).toHaveCount(0)
    await expect(main(page).getByRole('link', { name: 'Time: Bit a Bit' })).toBeVisible()
    await expect(main(page).locator('.ec-kpi')).toHaveText(['1Tentativas', '1Resolvidas', '0Só tentadas'])
    await expect(uploadBanBadge(page)).toHaveCount(0)
    await expect(sidebarProfileLink(page)).not.toHaveAttribute('aria-current', 'page')

    await page.goBack()
    await main(page).getByRole('link', { name: /ada/ }).click()

    await expect(page).toHaveURL(/\/perfil$/)
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Ada Lovelace')
    await expect(sidebarProfileLink(page)).toHaveAttribute('aria-current', 'page')
  })

  test('the own id redirects to Meu perfil', async ({ page }) => {
    await mockApi(page, ada)
    await page.goto('/perfil/1')

    await expect(page).toHaveURL(/\/perfil$/)
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Ada Lovelace')
  })

  test('an admin opens a banned user from the Usuários tab and sees the ban badge', async ({ page }) => {
    await mockApi(page, admin)
    await page.goto('/moderacao')

    await main(page).getByRole('tab', { name: /Usuários/ }).click()
    await main(page).getByRole('tabpanel').getByRole('link', { name: '@bruno' }).click()

    await expect(page).toHaveURL(/\/perfil\/2$/)
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('bruno')
    await expect(uploadBanBadge(page)).toBeVisible()
  })

  test('an unknown profile shows the not found state', async ({ page }) => {
    await mockApi(page, ada)
    await page.goto('/perfil/999')

    await expect(main(page).getByText('404 · NÃO ENCONTRADO')).toBeVisible()
    await expect(main(page).getByRole('heading', { name: 'Página não encontrada' })).toBeVisible()
  })
})

test.describe('profile at 390 px', () => {
  test.use({ viewport: mobile })

  test('the topbar keeps the logo, the lists are tabs and nothing scrolls sideways', async ({ page }) => {
    await mockApi(page, ada)
    await page.goto('/perfil')

    const topbar = page.locator('header.ec-topbar')
    await expect(topbar).toContainText('Meu perfil')
    await expect(topbar.locator('.ec-logo__mark')).toBeVisible()
    await expect(topbar.getByRole('link', { name: 'Voltar' })).toHaveCount(0)

    await expect(main(page).getByRole('heading', { level: 2, name: 'Questões resolvidas' })).toHaveCount(0)
    const solvedTab = main(page).getByRole('tab', { name: /Resolvidas/ })
    const triedTab = main(page).getByRole('tab', { name: /Tentadas/ })
    await expect(solvedTab).toHaveText('Resolvidas 2')
    await expect(triedTab).toHaveText('Tentadas 2')
    const panel = main(page).getByRole('tabpanel')
    await expect(panel.locator('.ec-li__title')).toHaveText(['Soma de prefixos', 'Caminho mínimo em grafos'])

    await solvedTab.focus()
    await page.keyboard.press('ArrowRight')

    await expect(triedTab).toBeFocused()
    await expect(triedTab).toHaveAttribute('aria-selected', 'true')
    await expect(panel.locator('.ec-li__title')).toHaveText(['Árvore de segmentos', 'Busca binária'])
    await expect(panel.getByText('Tentada', { exact: true })).toBeVisible()

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })
})
