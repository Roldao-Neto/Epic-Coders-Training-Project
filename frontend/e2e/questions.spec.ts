import { expect, test, type Page } from '@playwright/test'
import { desktop, failOnUnmockedRequests, main, mobile, problem, routeApi, toast } from './apiMock.ts'

type Verdict = 'Accepted' | 'WrongAnswer' | 'TimeLimit'

type StoredQuestion = {
  id: number
  title: string
  isExternal: boolean
  questionPath: string
  solutionPath: string | null
  authorId: number | null
  authorUsername: string | null
  videoSolutionId: number | null
  likes: number
  dislikes: number
}

type QuestionInput = Pick<StoredQuestion, 'title' | 'isExternal' | 'questionPath' | 'solutionPath'>

const ada = { id: 1, username: 'ada' }
const bruno = { id: 2, username: 'bruno' }

const session = { id: ada.id, username: ada.username, email: 'ada@example.com', role: 'user', githubName: 'Ada Lovelace' }

const metricFields = {
  Accepted: 'accepted',
  WrongAnswer: 'wrongAnswer',
  TimeLimit: 'timeLimit',
} as const

const mergeSort = {
  id: 20,
  url: 'https://www.youtube.com/watch?v=video20xxxx',
  title: 'Merge sort',
  durationSeconds: 680,
  likes: 3,
  dislikes: 1,
  authorId: bruno.id,
  authorUsername: bruno.username,
  roadmapId: 2,
  position: 0,
  status: 'Approved',
  rejectionReason: null,
}

function question(id: number, title: string, fields: Partial<StoredQuestion>): StoredQuestion {
  return {
    id,
    title,
    isExternal: false,
    questionPath: `/problemas/${id}.pdf`,
    solutionPath: null,
    authorId: bruno.id,
    authorUsername: bruno.username,
    videoSolutionId: null,
    likes: id,
    dislikes: 0,
    ...fields,
  }
}

function initialQuestions(): StoredQuestion[] {
  return [
    question(1, 'Soma de prefixos', { authorId: ada.id, authorUsername: ada.username }),
    question(2, 'Caminho mínimo em grafos', { isExternal: true, questionPath: 'https://codeforces.com/problemset/problem/20/C' }),
    question(3, 'Árvore de segmentos', {
      isExternal: true,
      questionPath: 'https://www.spoj.com/problems/GSS1/',
      videoSolutionId: mergeSort.id,
    }),
    question(4, 'Busca binária', {}),
  ]
}

type MockOptions = { attemptResponse?: Promise<void> }

async function mockApi(page: Page, { attemptResponse }: MockOptions = {}) {
  const questions = initialQuestions()
  const solved = [{ id: 1, title: 'Soma de prefixos' }]
  const tried: { id: number; title: string; lastVerdict: Verdict | null }[] = [
    { id: 2, title: 'Caminho mínimo em grafos', lastVerdict: 'WrongAnswer' },
  ]
  const metrics = new Map<number, Record<string, number>>()
  const writes: { method: string; path: string; body: unknown }[] = []
  let nextId = 5

  const metricOf = (id: number) => {
    const existing = metrics.get(id)
    if (existing) return existing
    const empty = {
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
    metrics.set(id, empty)
    return empty
  }

  await page.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ status: 200, body: '' }))

  await routeApi(page, async ({ route, method, path, body }) => {
    if (method === 'GET' && path === '/api/auth/me') return route.fulfill({ json: session })
    if (method === 'GET' && path === '/api/users/me') {
      return route.fulfill({
        json: {
          id: ada.id,
          username: ada.username,
          creationDate: '2026-01-10T12:00:00Z',
          teamId: null,
          isBannedFromVideos: false,
          metrics: metricOf(0),
          solved,
          tried,
        },
      })
    }
    if (method === 'GET' && path === '/api/videos') return route.fulfill({ json: [mergeSort] })
    if (method === 'GET' && path === `/api/videos/${mergeSort.id}`) return route.fulfill({ json: mergeSort })
    if (method === 'GET' && path === '/api/questions') return route.fulfill({ json: questions })
    if (method === 'POST' && path === '/api/questions') {
      const input = body() as QuestionInput
      writes.push({ method, path, body: input })
      const created = question(nextId++, input.title, { ...input, authorId: ada.id, authorUsername: ada.username, likes: 0 })
      questions.push(created)
      return route.fulfill({ status: 201, json: created })
    }

    const questionMatch = /^\/api\/questions\/(\d+)(\/metrics|\/attempts|\/video)?$/.exec(path)
    if (!questionMatch) return undefined
    const [, rawId, suffix] = questionMatch
    const target = questions.find((candidate) => candidate.id === Number(rawId))
    if (!target) return problem(route, 404, 'Question not found.')

    if (method === 'GET' && suffix === undefined) return route.fulfill({ json: target })
    if (method === 'GET' && suffix === '/metrics') return route.fulfill({ json: metricOf(target.id) })
    if (method === 'PUT' && suffix === undefined) {
      const input = body() as QuestionInput
      writes.push({ method, path, body: input })
      Object.assign(target, input)
      return route.fulfill({ json: target })
    }
    if (method === 'PUT' && suffix === '/video') {
      const { videoId } = body() as { videoId: number | null }
      writes.push({ method, path, body: { videoId } })
      target.videoSolutionId = videoId
      return route.fulfill({ json: target })
    }
    if (method === 'POST' && suffix === '/attempts') {
      const { verdict } = body() as { verdict: Verdict }
      writes.push({ method, path, body: { verdict } })
      await attemptResponse
      const questionMetric = metricOf(target.id)
      questionMetric.attempts += 1
      questionMetric[metricFields[verdict]] += 1
      const isSolved = verdict === 'Accepted'
      if (isSolved) solved.push({ id: target.id, title: target.title })
      else tried.push({ id: target.id, title: target.title, lastVerdict: verdict })
      return route.fulfill({ json: { solved: isSolved, tried: !isSolved } })
    }
    return undefined
  })

  return { writes }
}

failOnUnmockedRequests()

const countLine = (page: Page) => main(page).locator('p[aria-live="polite"]')

const rowTitles = (page: Page) => main(page).locator('ul.ec-list .ec-li__title')

const attemptCard = (page: Page) => main(page).getByRole('form', { name: 'Registrar tentativa' })

const attemptStatus = (page: Page) => attemptCard(page).locator('.ec-row').filter({ hasText: 'Sua situação:' })

test.describe('questions at 1440 px', () => {
  test.use({ viewport: desktop })

  test('search and chips combine and update the live count', async ({ page }) => {
    await mockApi(page)
    await page.goto('/questoes')

    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Banco de questões')
    await expect(countLine(page)).toHaveText('Mostrando 4 de 4 questões')
    const solvedRow = main(page).getByRole('link', { name: /Soma de prefixos/ })
    await expect(solvedRow).toContainText('Resolvida')
    await expect(solvedRow.locator('.ec-verdict')).toHaveText(/AC/)
    const triedRow = main(page).getByRole('link', { name: /Caminho mínimo em grafos/ })
    await expect(triedRow).toContainText('Tentada')
    await expect(triedRow.locator('.ec-verdict')).toHaveText(/WA/)
    await expect(triedRow).toContainText('codeforces.com')

    const search = main(page).getByRole('searchbox', { name: 'Buscar questões' })
    await search.fill('arvore')
    await expect(countLine(page)).toHaveText('Mostrando 1 de 4 questões')
    await expect(rowTitles(page)).toHaveText(['Árvore de segmentos'])
    await search.fill('')

    const filters = main(page).getByRole('group', { name: 'Filtros' })
    const recommended = filters.getByRole('button', { name: 'Recomendadas' })
    await recommended.click()
    await expect(recommended).toHaveAttribute('aria-pressed', 'true')
    await expect(countLine(page)).toHaveText('Mostrando 2 de 4 questões · filtros: Recomendadas')
    await expect(rowTitles(page)).toHaveText(['Caminho mínimo em grafos', 'Árvore de segmentos'])

    await filters.getByRole('button', { name: 'Com vídeo-solução' }).click()
    await expect(countLine(page)).toHaveText('Mostrando 1 de 4 questões · filtros: Recomendadas, Com vídeo-solução')
    await expect(rowTitles(page)).toHaveText(['Árvore de segmentos'])

    await search.fill('grafos')
    await expect(main(page).getByRole('heading', { name: 'Nenhuma questão com esses filtros' })).toBeVisible()
    await main(page).getByRole('button', { name: 'Limpar filtros' }).click()
    await expect(search).toHaveValue('')
    await expect(recommended).toHaveAttribute('aria-pressed', 'false')
    await expect(countLine(page)).toHaveText('Mostrando 4 de 4 questões')
  })

  test('an attempt chosen with arrow keys on the verdict radios shows the toast and the new status', async ({ page }) => {
    const { writes } = await mockApi(page)
    await page.goto('/questoes')
    await main(page).getByRole('link', { name: /Busca binária/ }).click()

    await expect(page).toHaveURL('/questoes/4')
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Busca binária')
    const card = attemptCard(page)
    await expect(attemptStatus(page)).toHaveText('Sua situação:Não tentada')
    const submit = card.getByRole('button', { name: 'Registrar tentativa' })
    await expect(submit).toBeDisabled()

    const verdicts = card.getByRole('group', { name: 'Veredicto da sua submissão' })
    await verdicts.getByRole('radio', { name: 'AC — Accepted' }).focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await expect(verdicts.getByRole('radio', { name: 'TLE — Time Limit' })).toBeChecked()
    await page.keyboard.press('ArrowLeft')
    const wrongAnswer = verdicts.getByRole('radio', { name: 'WA — Wrong Answer' })
    await expect(wrongAnswer).toBeChecked()
    await expect(wrongAnswer).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(submit).toBeFocused()
    await page.keyboard.press('Enter')

    const recorded = toast(page, 'Tentativa registrada')
    await expect(recorded).toHaveClass(/ec-b-success/)
    await expect(recorded).toContainText('WA em Busca binária.')
    await expect(attemptStatus(page)).toContainText('WA')
    await expect(wrongAnswer).not.toBeChecked()
    await expect(main(page).getByRole('listitem', { name: 'WA, 1 tentativa, 100%' })).toBeVisible()
    expect(writes).toEqual([{ method: 'POST', path: '/api/questions/4/attempts', body: { verdict: 'WrongAnswer' } }])
  })

  test('the form rejects a URL as an internal path, creates a question and edits it', async ({ page }) => {
    const { writes } = await mockApi(page)
    await page.goto('/questoes')
    await main(page).getByRole('link', { name: 'Nova questão' }).click()

    await expect(page).toHaveURL('/questoes/nova')
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Nova questão')
    await main(page).getByLabel('Título').fill('Prefixos 2D')
    await expect(main(page).getByRole('radio', { name: /Interna \(autoral\)/ })).toBeChecked()
    const statement = main(page).getByLabel('Caminho do enunciado')
    await statement.fill('https://codeforces.com/problemset/problem/1/A')
    await main(page).getByRole('button', { name: 'Salvar questão' }).click()

    await expect(statement).toHaveAttribute('aria-invalid', 'true')
    await expect(statement).toHaveAccessibleDescription(
      /Um caminho interno não pode começar com protocolo \(ex\.: https:\)\./,
    )
    expect(writes).toEqual([])

    await statement.fill('/problemas/prefixos-2d.pdf')
    await main(page).getByLabel('Vídeo-solução (opcional)').selectOption({ label: 'Merge sort' })
    await main(page).getByRole('button', { name: 'Salvar questão' }).click()

    await expect(page).toHaveURL('/questoes/5')
    await expect(toast(page, 'Questão criada')).toHaveClass(/ec-b-success/)
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Prefixos 2D')
    await expect(main(page).getByRole('heading', { name: 'Vídeo-solução' })).toBeVisible()
    await expect(main(page).locator('iframe[title="Merge sort"]')).toBeAttached()

    await main(page).getByRole('link', { name: 'Editar' }).click()
    await expect(page).toHaveURL('/questoes/5/editar')
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Editar questão')
    const title = main(page).getByLabel('Título')
    await expect(title).toHaveValue('Prefixos 2D')
    await title.fill('Somas de prefixos 2D')
    await main(page).getByRole('button', { name: 'Salvar questão' }).click()

    await expect(page).toHaveURL('/questoes/5')
    await expect(toast(page, 'Questão atualizada')).toBeVisible()
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Somas de prefixos 2D')

    const input = { isExternal: false, questionPath: '/problemas/prefixos-2d.pdf', solutionPath: null }
    expect(writes).toEqual([
      { method: 'POST', path: '/api/questions', body: { title: 'Prefixos 2D', ...input } },
      { method: 'PUT', path: '/api/questions/5/video', body: { videoId: mergeSort.id } },
      { method: 'PUT', path: '/api/questions/5', body: { title: 'Somas de prefixos 2D', ...input } },
    ])
  })
})

test.describe('questions at 390 px', () => {
  test.use({ viewport: mobile })

  test('the list fits the narrow layout without horizontal scroll', async ({ page }) => {
    await mockApi(page)
    await page.goto('/questoes')

    await expect(countLine(page)).toHaveText('Mostrando 4 de 4 questões')
    await expect(main(page).getByRole('searchbox', { name: 'Buscar questões' })).toBeInViewport()
    for (const chip of ['Autorais', 'Recomendadas', 'Com vídeo-solução']) {
      await expect(main(page).getByRole('button', { name: chip })).toBeInViewport({ ratio: 1 })
    }
    await expect(main(page).getByRole('link', { name: /Soma de prefixos/ })).toBeInViewport({ ratio: 1 })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('Esc closes the menu drawer while a toast is visible', async ({ page }) => {
    await mockApi(page)
    await page.goto('/questoes/4')

    const card = attemptCard(page)
    await card.locator('label.ec-vopt').filter({ hasText: 'Accepted' }).click()
    await card.getByRole('button', { name: 'Registrar tentativa' }).click()
    await expect(toast(page, 'Tentativa registrada')).toBeVisible()

    const openMenu = page.getByRole('button', { name: 'Abrir menu' })
    await openMenu.click()
    const drawer = page.getByRole('dialog', { name: 'Menu' })
    await expect(drawer).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(drawer).toBeHidden()
    await expect(openMenu).toBeFocused()
    await expect(toast(page, 'Tentativa registrada')).toBeVisible()
  })

  test('Esc closes the menu drawer when a toast appears while it is open', async ({ page }) => {
    let releaseAttempt = () => {}
    const attemptResponse = new Promise<void>((resolve) => {
      releaseAttempt = resolve
    })
    await mockApi(page, { attemptResponse })
    await page.goto('/questoes/4')

    const card = attemptCard(page)
    await card.locator('label.ec-vopt').filter({ hasText: 'Accepted' }).click()
    await card.getByRole('button', { name: 'Registrar tentativa' }).click()
    const openMenu = page.getByRole('button', { name: 'Abrir menu' })
    await openMenu.click()
    const drawer = page.getByRole('dialog', { name: 'Menu' })
    await expect(drawer).toBeVisible()

    releaseAttempt()
    await expect(toast(page, 'Tentativa registrada')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(drawer).toBeHidden()
    await expect(openMenu).toBeFocused()
    await expect(toast(page, 'Tentativa registrada')).toBeVisible()
  })
})
