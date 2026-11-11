import { expect, test, type Page } from '@playwright/test'
import { desktop, failOnUnmockedRequests, main, problem, routeApi, toast } from './apiMock.ts'

type VideoStatus = 'Pending' | 'Approved' | 'Rejected'

type StoredRoadmap = { id: number; title: string; isOpenAccess: boolean; position: number; parentId: number | null }

type StoredVideo = {
  id: number
  url: string
  title: string
  durationSeconds: number
  likes: number
  dislikes: number
  authorId: number | null
  authorUsername: string | null
  roadmapId: number
  position: number
  status: VideoStatus
  rejectionReason: string | null
}

type BannedUser = { id: number; username: string; bannedWhen: string }

type Write = { method: string; path: string; body: unknown }

const admin = { id: 9, username: 'coordenacao', email: 'coord@example.com', role: 'admin', githubName: 'Coordenação' }
const bruno = { id: 2, username: 'bruno' }
const carla = { id: 3, username: 'carla' }
const davi = { id: 4, username: 'davi' }
const eva = { id: 5, username: 'eva' }

const fundamentals = 1
const graphs = 3
const strings = 4

function initialRoadmaps(): StoredRoadmap[] {
  return [
    { id: fundamentals, title: 'Fundamentos', isOpenAccess: true, position: 0, parentId: null },
    { id: 2, title: 'Ordenação', isOpenAccess: true, position: 0, parentId: fundamentals },
    { id: graphs, title: 'Grafos', isOpenAccess: false, position: 1, parentId: null },
    { id: strings, title: 'Strings', isOpenAccess: false, position: 2, parentId: null },
  ]
}

function video(
  id: number,
  roadmapId: number,
  position: number,
  title: string,
  author: { id: number; username: string },
  status: VideoStatus = 'Approved',
): StoredVideo {
  return {
    id,
    url: `https://www.youtube.com/watch?v=${`video${id}`.padEnd(11, 'x')}`,
    title,
    durationSeconds: 600 + id,
    likes: 0,
    dislikes: 0,
    authorId: author.id,
    authorUsername: author.username,
    roadmapId,
    position,
    status,
    rejectionReason: null,
  }
}

function initialVideos(): StoredVideo[] {
  return [
    video(10, fundamentals, 0, 'Complexidade de algoritmos', bruno),
    video(11, fundamentals, 1, 'Entrada e saída rápidas', bruno),
    video(12, fundamentals, 2, 'Aritmética modular', bruno),
    video(42, fundamentals, 3, 'Two pointers', carla, 'Pending'),
    video(30, graphs, 0, 'BFS e DFS', bruno),
    video(40, graphs, 1, 'Dijkstra', carla, 'Pending'),
    video(41, strings, 0, 'KMP', davi, 'Pending'),
  ]
}

const byPosition = (left: { position: number; id: number }, right: { position: number; id: number }) =>
  left.position - right.position || left.id - right.id

async function mockApi(page: Page) {
  const roadmaps = initialRoadmaps()
  const videos = initialVideos()
  const bans: BannedUser[] = [{ id: eva.id, username: eva.username, bannedWhen: '2026-10-01T12:00:00Z' }]
  const accounts = [bruno, carla, davi, eva]
  const writes: Write[] = []
  let nextRoadmapId = 100

  function roadmapResponse(roadmap: StoredRoadmap) {
    return {
      ...roadmap,
      children: roadmaps
        .filter((child) => child.parentId === roadmap.id)
        .sort(byPosition)
        .map(({ id, title, isOpenAccess, position }) => ({ id, title, isOpenAccess, position })),
      videos: videos
        .filter((candidate) => candidate.roadmapId === roadmap.id && candidate.status !== 'Rejected')
        .sort(byPosition)
        .map(({ id, title, url, durationSeconds, position, status, authorId, authorUsername, rejectionReason }) => ({
          id,
          title,
          url,
          durationSeconds,
          position,
          status,
          authorId,
          authorUsername,
          rejectionReason,
        })),
    }
  }

  await routeApi(page, ({ route, method, path, body }) => {
    if (method !== 'GET') writes.push({ method, path, body: method === 'DELETE' ? null : body() })

    if (method === 'GET' && path === '/api/auth/me') return route.fulfill({ json: admin })
    if (method === 'GET' && path === '/api/roadmaps') {
      return route.fulfill({ json: roadmaps.filter((roadmap) => roadmap.parentId === null).sort(byPosition).map(roadmapResponse) })
    }
    if (method === 'POST' && path === '/api/roadmaps') {
      const created = { id: nextRoadmapId++, ...(body() as Omit<StoredRoadmap, 'id'>) }
      roadmaps.push(created)
      return route.fulfill({ status: 201, json: roadmapResponse(created) })
    }
    const roadmapMatch = /^\/api\/roadmaps\/(\d+)$/.exec(path)
    if (roadmapMatch) {
      const roadmap = roadmaps.find((candidate) => candidate.id === Number(roadmapMatch[1]))
      if (!roadmap) return problem(route, 404, 'Roadmap not found.')
      if (method === 'GET') return route.fulfill({ json: roadmapResponse(roadmap) })
      if (method === 'PUT') {
        Object.assign(roadmap, body())
        return route.fulfill({ json: roadmapResponse(roadmap) })
      }
      return undefined
    }

    if (method === 'GET' && path === '/api/videos/pending') {
      return route.fulfill({ json: videos.filter((candidate) => candidate.status === 'Pending').sort(byPosition) })
    }
    const videoMatch = /^\/api\/videos\/(\d+)\/(approve|reject|placement)$/.exec(path)
    if (videoMatch) {
      const [, rawId, action] = videoMatch
      const target = videos.find((candidate) => candidate.id === Number(rawId))
      if (!target) return problem(route, 404, 'Video not found.')
      if (method === 'POST' && action === 'approve') {
        Object.assign(target, { status: 'Approved', rejectionReason: null })
        return route.fulfill({ json: target })
      }
      if (method === 'POST' && action === 'reject') {
        const { reason } = body() as { reason: string }
        Object.assign(target, { status: 'Rejected', rejectionReason: reason })
        return route.fulfill({ json: target })
      }
      if (method === 'PUT' && action === 'placement') {
        Object.assign(target, body())
        return route.fulfill({ json: target })
      }
      return undefined
    }

    if (method === 'GET' && path === '/api/users/video-bans') return route.fulfill({ json: bans })
    const banMatch = /^\/api\/users\/(\d+)\/video-ban$/.exec(path)
    if (banMatch) {
      const account = accounts.find((candidate) => candidate.id === Number(banMatch[1]))
      if (!account) return problem(route, 404, 'User not found.')
      const index = bans.findIndex((banned) => banned.id === account.id)
      if (method === 'PUT' && index < 0) bans.push({ ...account, bannedWhen: new Date().toISOString() })
      if (method === 'DELETE' && index >= 0) bans.splice(index, 1)
      return method === 'PUT' || method === 'DELETE' ? route.fulfill({ status: 204 }) : undefined
    }
    return undefined
  })

  return { writes }
}

failOnUnmockedRequests()

test.use({ viewport: desktop })

const roadmapCard = (page: Page, title: string) =>
  main(page).locator('ol.ec-grid > li').filter({ has: page.getByRole('heading', { name: title }) })

const pendingCard = (page: Page, title: string) =>
  main(page).getByRole('tabpanel').locator('li.ec-card').filter({ has: page.getByRole('heading', { name: title }) })

const tab = (page: Page, name: RegExp) => main(page).getByRole('tab', { name })

test('the admin reorders roadmaps with the move buttons and saves the order', async ({ page }) => {
  const { writes } = await mockApi(page)
  await page.goto('/trilhas')

  const titles = main(page).getByRole('heading', { level: 2 })
  await expect(titles).toHaveText(['Fundamentos', 'Grafos', 'Strings'])
  const saveOrder = main(page).getByRole('button', { name: 'Salvar ordem' })
  await expect(saveOrder).toBeDisabled()
  await expect(roadmapCard(page, 'Fundamentos').getByRole('button', { name: 'Mover para cima' })).toBeDisabled()

  const moveDown = roadmapCard(page, 'Fundamentos').getByRole('button', { name: 'Mover para baixo' })
  await moveDown.click()
  await expect(titles).toHaveText(['Grafos', 'Fundamentos', 'Strings'])
  await expect(moveDown).toBeFocused()
  await expect(main(page).locator('p.ec-sr[aria-live="polite"]')).toHaveText('Fundamentos movida para a posição 2')

  await roadmapCard(page, 'Strings').getByRole('button', { name: 'Mover para cima' }).click()
  await expect(titles).toHaveText(['Grafos', 'Strings', 'Fundamentos'])
  await expect(saveOrder).toBeEnabled()
  await saveOrder.click()

  await expect(toast(page, 'Ordem salva')).toHaveClass(/ec-b-success/)
  await expect(saveOrder).toBeDisabled()
  await expect(titles).toHaveText(['Grafos', 'Strings', 'Fundamentos'])
  await expect(main(page).locator('ol.ec-grid .ec-num')).toHaveText(['01', '02', '03'])
  expect(writes).toEqual(
    expect.arrayContaining([
      { method: 'PUT', path: '/api/roadmaps/3', body: { title: 'Grafos', isOpenAccess: false, parentId: null, position: 0 } },
      { method: 'PUT', path: '/api/roadmaps/4', body: { title: 'Strings', isOpenAccess: false, parentId: null, position: 1 } },
      { method: 'PUT', path: '/api/roadmaps/1', body: { title: 'Fundamentos', isOpenAccess: true, parentId: null, position: 2 } },
    ]),
  )
  expect(writes).toHaveLength(3)
})

test('the admin creates a subtrilha and reorders the videos of a roadmap', async ({ page }) => {
  const { writes } = await mockApi(page)
  await page.goto('/trilhas/1')

  await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Fundamentos')
  await main(page).getByRole('button', { name: 'Nova subtrilha' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nova subtrilha' })
  await dialog.getByLabel('Título').fill('Busca')
  await dialog.getByRole('button', { name: 'Criar subtrilha' }).click()

  await expect(page).toHaveURL('/trilhas/100')
  await expect(toast(page, 'Trilha criada')).toHaveClass(/ec-b-success/)
  await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Busca')
  await expect(main(page).getByText('Subtrilha de Fundamentos.')).toBeVisible()
  expect(writes).toEqual([
    { method: 'POST', path: '/api/roadmaps', body: { title: 'Busca', isOpenAccess: false, parentId: 1, position: 1 } },
  ])

  await main(page).getByRole('navigation', { name: 'Trilha de navegação' }).getByRole('link', { name: 'Fundamentos' }).click()
  await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Fundamentos')
  await expect(main(page).getByRole('link', { name: /^(Ordenação|Busca)/ })).toHaveText([/Ordenação/, /Busca/])

  const videoTitles = main(page).locator('ol.ec-list .ec-li__title')
  await expect(videoTitles).toHaveText(['Complexidade de algoritmos', 'Entrada e saída rápidas', 'Aritmética modular'])
  const modular = main(page).locator('ol.ec-list > li').filter({ hasText: 'Aritmética modular' })
  const moveUp = modular.getByRole('button', { name: 'Mover para cima' })
  await moveUp.click()
  await expect(videoTitles).toHaveText(['Complexidade de algoritmos', 'Aritmética modular', 'Entrada e saída rápidas'])
  await expect(moveUp).toBeFocused()
  await expect(main(page).locator('p.ec-sr[aria-live="polite"]')).toHaveText('Aritmética modular movido para a posição 2')

  await main(page).getByRole('button', { name: 'Salvar ordem' }).click()
  await expect(toast(page, 'Ordem salva')).toBeVisible()
  await expect(main(page).getByRole('button', { name: 'Salvar ordem' })).toBeDisabled()
  await expect(videoTitles).toHaveText(['Complexidade de algoritmos', 'Aritmética modular', 'Entrada e saída rápidas'])
  expect(writes.slice(1)).toEqual(
    expect.arrayContaining([
      { method: 'PUT', path: '/api/videos/12/placement', body: { roadmapId: 1, position: 1 } },
      { method: 'PUT', path: '/api/videos/11/placement', body: { roadmapId: 1, position: 2 } },
    ]),
  )
  expect(writes).toHaveLength(3)
})

test('the admin rejects a pending video with a required reason and approves another with placement', async ({ page }) => {
  const { writes } = await mockApi(page)
  await page.goto('/moderacao')

  await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Moderação')
  await expect(tab(page, /Vídeos pendentes/)).toHaveText('Vídeos pendentes 3')

  const kmp = pendingCard(page, 'KMP')
  await expect(kmp).toContainText('Trilha sugerida: Strings')
  const rejectButton = kmp.getByRole('button', { name: 'Rejeitar' })
  await rejectButton.click()
  const dialog = page.getByRole('dialog', { name: 'Rejeitar “KMP”?' })
  await dialog.getByRole('button', { name: 'Rejeitar vídeo' }).click()
  const reason = dialog.getByLabel('Motivo da rejeição')
  await expect(reason).toHaveAttribute('aria-invalid', 'true')
  await expect(reason).toHaveAccessibleDescription(/Informe o motivo da rejeição\./)
  expect(writes).toEqual([])

  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(rejectButton).toBeFocused()

  await rejectButton.click()
  await expect(reason).toHaveValue('')
  await reason.fill('  Áudio inaudível.  ')
  await dialog.getByRole('button', { name: 'Rejeitar vídeo' }).click()
  await expect(toast(page, 'Vídeo rejeitado')).toHaveClass(/ec-b-success/)
  await expect(kmp).toHaveCount(0)
  await expect(tab(page, /Vídeos pendentes/)).toHaveText('Vídeos pendentes 2')
  expect(writes).toEqual([{ method: 'POST', path: '/api/videos/41/reject', body: { reason: 'Áudio inaudível.' } }])

  const dijkstra = pendingCard(page, 'Dijkstra')
  await expect(dijkstra).toContainText('Trilha sugerida: Grafos')
  await expect(dijkstra.getByLabel('Trilha', { exact: true })).toHaveValue('3')
  const position = dijkstra.getByLabel('Posição', { exact: true })
  await expect(position.locator('option')).toHaveText(['Posição 01', 'No fim'])
  await position.selectOption({ label: 'Posição 01' })
  await dijkstra.getByRole('button', { name: 'Aprovar' }).click()

  await expect(toast(page, 'Vídeo aprovado')).toContainText('Dijkstra')
  await expect(dijkstra).toHaveCount(0)
  await expect(tab(page, /Vídeos pendentes/)).toHaveText('Vídeos pendentes 1')
  expect(writes.slice(1, 3)).toEqual(
    expect.arrayContaining([
      { method: 'PUT', path: '/api/videos/40/placement', body: { roadmapId: 3, position: 0 } },
      { method: 'PUT', path: '/api/videos/30/placement', body: { roadmapId: 3, position: 1 } },
    ]),
  )
  expect(writes.slice(3)).toEqual([{ method: 'POST', path: '/api/videos/40/approve', body: null }])
})

test('the admin bans an author from a pending card and unbans a user in the Usuários tab', async ({ page }) => {
  const { writes } = await mockApi(page)
  await page.goto('/moderacao')

  await expect(tab(page, /Usuários/)).toHaveText('Usuários 1')
  const twoPointers = pendingCard(page, 'Two pointers')
  await twoPointers.getByRole('button', { name: 'Banir envios de @carla' }).click()
  const dialog = page.getByRole('dialog', { name: 'Banir @carla de enviar vídeos?' })
  await expect(dialog).toContainText('Os vídeos já enviados continuam na fila.')
  await dialog.getByRole('button', { name: 'Banir envios' }).click()

  await expect(toast(page, 'Envios bloqueados')).toContainText('@carla')
  await expect(main(page).getByRole('button', { name: 'Banir envios de @carla' })).toHaveCount(0)
  await expect(main(page).getByRole('button', { name: 'Banir envios de @davi' })).toBeVisible()
  await expect(tab(page, /Usuários/)).toHaveText('Usuários 2')

  await tab(page, /Usuários/).click()
  const panel = main(page).getByRole('tabpanel')
  await expect(panel.getByRole('heading', { name: 'Usuários proibidos de enviar vídeos' })).toBeVisible()
  const rows = panel.locator('ul.ec-list > li')
  await expect(rows.locator('.ec-li__title')).toHaveText(['@eva', '@carla'])
  const evaRow = rows.filter({ hasText: '@eva' })
  await expect(evaRow).toContainText('desde 01/10/2026')
  await expect(evaRow).toContainText('Banido')

  await evaRow.getByRole('button', { name: 'Desbanir @eva' }).click()
  await expect(toast(page, 'Envios liberados')).toContainText('@eva')
  await expect(rows.locator('.ec-li__title')).toHaveText(['@carla'])
  await expect(tab(page, /Usuários/)).toHaveText('Usuários 1')

  expect(writes).toEqual([
    { method: 'PUT', path: '/api/users/3/video-ban', body: null },
    { method: 'DELETE', path: '/api/users/5/video-ban', body: null },
  ])
})
