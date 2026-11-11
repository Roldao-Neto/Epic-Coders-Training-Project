import { expect, test, type Page, type Route } from '@playwright/test'

const desktop = { width: 1440, height: 900 }
const mobile = { width: 390, height: 844 }

type Member = { id: number; username: string }
type Team = { id: number; name: string; creationDate: string; creatorId: number; managerId: number; members: Member[] }
type StudyGroup = { id: number; name: string; creatorId: number; managerId: number; members: Member[] }

const ada = { id: 1, username: 'ada' }
const bruno = { id: 2, username: 'bruno' }
const carla = { id: 3, username: 'carla' }
const davi = { id: 4, username: 'davi' }
const eva = { id: 5, username: 'eva' }
const users = [ada, bruno, carla, davi, eva]

const session = { id: ada.id, username: ada.username, email: 'ada@example.com', role: 'user', githubName: 'Ada Lovelace' }

const teamMetrics = {
  attempts: 20,
  accepted: 8,
  wrongAnswer: 6,
  timeLimit: 2,
  memoryLimit: 1,
  runtimeError: 1,
  compilationError: 1,
  idlenessLimitExceeded: 1,
  securityViolation: 0,
}

const emptyMetrics = Object.fromEntries(Object.keys(teamMetrics).map((field) => [field, 0]))

function team(id: number, name: string, managerId: number, members: Member[]): Team {
  return { id, name, creationDate: '2026-03-14T12:00:00Z', creatorId: managerId, managerId, members }
}

function group(id: number, name: string, managerId: number, members: Member[]): StudyGroup {
  return { id, name, creatorId: managerId, managerId, members }
}

function profile(member: Member, solvedCount: number) {
  return {
    id: member.id,
    username: member.username,
    creationDate: '2026-01-10T12:00:00Z',
    teamId: null,
    isBannedFromVideos: false,
    metrics: emptyMetrics,
    solved: Array.from({ length: solvedCount }, (_, index) => ({ id: index + 1, title: `Questão ${index + 1}` })),
    tried: [],
  }
}

function problem(route: Route, status: number, detail: string) {
  return route.fulfill({ status, contentType: 'application/problem+json', json: { title: 'Error', status, detail } })
}

const byId = (left: Member, right: Member) => left.id - right.id

let unmockedRequests: string[] = []

test.beforeEach(() => {
  unmockedRequests = []
})

test.afterEach(() => {
  expect(unmockedRequests).toEqual([])
})

function unmocked(route: Route, method: string, path: string) {
  unmockedRequests.push(`${method} ${path}`)
  return problem(route, 501, `Unmocked ${method} ${path}`)
}

async function mockApi(page: Page, initial: { teams?: Team[]; groups?: StudyGroup[] }) {
  const teams = initial.teams ?? []
  const groups = initial.groups ?? []
  const me = users.find((user) => user.id === session.id) as Member

  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    (route) => {
      const request = route.request()
      const method = request.method()
      const path = new URL(request.url()).pathname

      if (method === 'GET' && path === '/api/auth/me') return route.fulfill({ json: session })
      if (method === 'GET' && path === '/api/teams') return route.fulfill({ json: teams })
      if (method === 'GET' && path === '/api/study-groups') return route.fulfill({ json: groups })

      const userMatch = /^\/api\/users\/(\d+)$/.exec(path)
      if (method === 'GET' && userMatch) {
        const user = users.find((candidate) => candidate.id === Number(userMatch[1]))
        return user ? route.fulfill({ json: profile(user, user.id * 2) }) : problem(route, 404, 'User not found.')
      }

      const communityMatch = /^\/api\/(teams|study-groups)\/(\d+)(\/metrics|\/members|\/members\/me)?$/.exec(path)
      if (!communityMatch) return unmocked(route, method, path)
      const [, collection, rawId, suffix] = communityMatch
      const communities: (Team | StudyGroup)[] = collection === 'teams' ? teams : groups
      const index = communities.findIndex((community) => community.id === Number(rawId))
      const community = communities[index]
      if (!community) return problem(route, 404, 'Not found.')

      if (method === 'GET' && suffix === undefined) return route.fulfill({ json: community })
      if (method === 'GET' && suffix === '/metrics') return route.fulfill({ json: teamMetrics })
      if (method === 'DELETE' && suffix === undefined) {
        communities.splice(index, 1)
        return route.fulfill({ status: 204 })
      }
      if (method === 'POST' && suffix === '/members') {
        community.members = [...community.members, me].sort(byId)
        return route.fulfill({ json: community })
      }
      if (method === 'DELETE' && suffix === '/members/me') {
        community.members = community.members.filter((member) => member.id !== me.id)
        return route.fulfill({ status: 204 })
      }
      return unmocked(route, method, path)
    },
  )
}

const main = (page: Page) => page.locator('main')

const toast = (page: Page, title: string) => page.locator('.ec-toast').filter({ hasText: title })

test.describe('teams at 1440 px', () => {
  test.use({ viewport: desktop })

  test('a user without a team joins Bit a Bit', async ({ page }) => {
    await mockApi(page, {
      teams: [team(10, 'Bit a Bit', bruno.id, [bruno, carla]), team(11, 'Full Stack', davi.id, [davi, eva, { id: 6, username: 'fabio' }])],
    })
    await page.goto('/times')

    const bitABit = main(page).getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Bit a Bit' }) })
    const fullStack = main(page).getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Full Stack' }) })
    await expect(fullStack.getByRole('button', { name: 'Time completo' })).toBeDisabled()
    await expect(bitABit.getByText('2/3 membros')).toBeVisible()

    await bitABit.getByRole('button', { name: 'Entrar' }).click()

    await expect(bitABit.getByText('Seu time')).toBeVisible()
    await expect(bitABit.getByText('3/3 membros')).toBeVisible()
    await expect(toast(page, 'Você entrou no time')).toHaveClass(/ec-b-success/)
    await expect(main(page).getByRole('note')).toContainText('Você já está no time Bit a Bit')
    await expect(main(page).getByRole('button', { name: 'Criar time' })).toBeDisabled()
  })

  test('the manager sees the metrics and disbands the team', async ({ page }) => {
    await mockApi(page, { teams: [team(10, 'Bit a Bit', ada.id, [ada, bruno])] })
    await page.goto('/times/10')

    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Bit a Bit')
    await expect(main(page).getByText('Time criado em 14/03/2026 · você gerencia este time')).toBeVisible()
    await expect(main(page).locator('.ec-kpi')).toHaveText(['20Tentativas', '8Aceitas (AC)', '40%Taxa de AC'])
    const chartRows = main(page).locator('.ec-chart').getByRole('listitem')
    await expect(chartRows).toHaveCount(8)
    await expect(chartRows.first()).toHaveAccessibleName('AC, 8 tentativas, 40%')
    await expect(main(page).getByText('4 resolvidas')).toBeVisible()

    const disbandTrigger = main(page).getByRole('button', { name: 'Dissolver time' })
    await disbandTrigger.click()
    const dialog = page.getByRole('dialog', { name: 'Dissolver o time “Bit a Bit”?' })
    const confirm = dialog.getByRole('button', { name: 'Dissolver time' })
    const confirmation = dialog.getByLabel('Digite o nome do time para confirmar')
    await expect(confirm).toBeDisabled()
    await confirmation.fill('Bit a')
    await expect(confirm).toBeDisabled()

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(disbandTrigger).toBeFocused()

    await disbandTrigger.click()
    await confirmation.fill('Bit a Bit')
    await expect(confirm).toBeEnabled()
    await confirm.click()

    await expect(page).toHaveURL(/\/times$/)
    await expect(toast(page, 'Time dissolvido')).toHaveClass(/ec-b-success/)
    await expect(main(page).getByText('Nenhum time ainda')).toBeVisible()
  })

  test('a member sees only Sair', async ({ page }) => {
    await mockApi(page, { teams: [team(10, 'Bit a Bit', bruno.id, [ada, bruno])] })
    await page.goto('/times/10')

    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Bit a Bit')
    await expect(main(page).locator('.ec-page-head').getByRole('button')).toHaveText(['Sair'])
  })
})

test.describe('study groups at 1440 px', () => {
  test.use({ viewport: desktop })

  test('the Meus grupos tab, reached with arrow keys, filters the cards', async ({ page }) => {
    await mockApi(page, {
      groups: [
        group(20, 'Grafos', bruno.id, [ada, bruno]),
        group(21, 'Programação dinâmica', carla.id, [carla]),
        group(22, 'Strings', ada.id, [ada]),
      ],
    })
    await page.goto('/grupos')

    const allTab = page.getByRole('tab', { name: /Todos/ })
    const mineTab = page.getByRole('tab', { name: /Meus grupos/ })
    await expect(allTab).toHaveText('Todos 3')
    await expect(mineTab).toHaveText('Meus grupos 2')
    await expect(page.getByRole('tabpanel').getByRole('heading', { level: 2 })).toHaveText([
      'Grafos',
      'Programação dinâmica',
      'Strings',
    ])

    await allTab.focus()
    await page.keyboard.press('ArrowRight')

    await expect(mineTab).toBeFocused()
    await expect(mineTab).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('tabpanel').getByRole('heading', { level: 2 })).toHaveText(['Grafos', 'Strings'])
  })
})

test.describe('team detail at 390 px', () => {
  test.use({ viewport: mobile })

  test('the topbar shows Voltar and the title, and an open dialog stays in view', async ({ page }) => {
    await mockApi(page, { teams: [team(10, 'Bit a Bit', ada.id, [ada, bruno])] })
    await page.goto('/times/10')

    const topbar = page.locator('header.ec-topbar')
    await expect(topbar.getByRole('link', { name: 'Voltar' })).toHaveAttribute('href', '/times')
    await expect(topbar).toContainText('Bit a Bit')

    await main(page).getByRole('button', { name: 'Dissolver time' }).click()
    await expect(page.getByRole('dialog', { name: 'Dissolver o time “Bit a Bit”?' })).toBeInViewport({ ratio: 1 })
  })
})
