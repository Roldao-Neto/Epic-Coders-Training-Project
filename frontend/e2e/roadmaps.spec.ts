import { expect, test, type Page } from '@playwright/test'
import { desktop, failOnUnmockedRequests, main, mobile, problem, routeApi, toast } from './apiMock.ts'

type VideoStatus = 'Pending' | 'Approved' | 'Rejected'

type StoredRoadmap = { id: number; title: string; isOpenAccess: boolean; position: number; parentId: number | null }

type StoredVideo = {
  id: number
  url: string
  title: string
  durationSeconds: number
  likes: number
  dislikes: number
  liked: boolean
  disliked: boolean
  authorId: number | null
  authorUsername: string | null
  roadmapId: number
  position: number
  status: VideoStatus
  rejectionReason: string | null
}

type StoredComment = {
  id: number
  videoId: number
  parentId: number | null
  authorId: number
  authorUsername: string
  text: string
  date: string
  isDeleted: boolean
}

type CommentResponse = Omit<StoredComment, 'videoId' | 'parentId'> & { replies: CommentResponse[] }

const ada = { id: 1, username: 'ada' }
const bruno = { id: 2, username: 'bruno' }

const session = { id: ada.id, username: ada.username, email: 'ada@example.com', role: 'user', githubName: 'Ada Lovelace' }

const removedCommentText = '[comentário removido]'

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

const fundamentals = { id: 1, title: 'Fundamentos', isOpenAccess: true, position: 0, parentId: null }
const sorting = { id: 2, title: 'Ordenação', isOpenAccess: true, position: 0, parentId: fundamentals.id }
const graphs = { id: 3, title: 'Grafos', isOpenAccess: false, position: 1, parentId: null }

function video(id: number, roadmapId: number, position: number, title: string, durationSeconds: number): StoredVideo {
  return {
    id,
    url: `https://www.youtube.com/watch?v=${`video${id}`.padEnd(11, 'x')}`,
    title,
    durationSeconds,
    likes: 3,
    dislikes: 1,
    liked: false,
    disliked: false,
    authorId: bruno.id,
    authorUsername: bruno.username,
    roadmapId,
    position,
    status: 'Approved',
    rejectionReason: null,
  }
}

function initialVideos(): StoredVideo[] {
  return [
    video(10, fundamentals.id, 0, 'Complexidade de algoritmos', 754),
    video(20, sorting.id, 0, 'Merge sort', 680),
    video(21, sorting.id, 1, 'Quick sort', 905),
    video(30, graphs.id, 0, 'BFS e DFS', 1200),
  ]
}

type MockOptions = { signedIn: boolean; bannedFromVideos?: boolean }

async function mockApi(page: Page, { signedIn, bannedFromVideos = false }: MockOptions) {
  const roadmaps: StoredRoadmap[] = [fundamentals, sorting, graphs]
  const videos = initialVideos()
  const comments: StoredComment[] = [
    {
      id: 100,
      videoId: 20,
      parentId: null,
      authorId: bruno.id,
      authorUsername: bruno.username,
      text: 'Ótima explicação do merge.',
      date: '2026-11-10T12:00:00Z',
      isDeleted: false,
    },
  ]
  let nextId = 200

  const isVisibleVideo = (candidate: StoredVideo) =>
    candidate.status === 'Approved' || (signedIn && candidate.authorId === ada.id)
  const isVisibleRoadmap = (roadmap: StoredRoadmap) => signedIn || roadmap.isOpenAccess
  const byPosition = (left: { position: number; id: number }, right: { position: number; id: number }) =>
    left.position - right.position || left.id - right.id

  function roadmapResponse(roadmap: StoredRoadmap) {
    const parent = roadmaps.find((candidate) => candidate.id === roadmap.parentId)
    return {
      id: roadmap.id,
      title: roadmap.title,
      isOpenAccess: roadmap.isOpenAccess,
      position: roadmap.position,
      parentId: parent && isVisibleRoadmap(parent) ? parent.id : null,
      children: roadmaps
        .filter((child) => child.parentId === roadmap.id && isVisibleRoadmap(child))
        .sort(byPosition)
        .map(({ id, title, isOpenAccess, position }) => ({ id, title, isOpenAccess, position })),
      videos: videos
        .filter((candidate) => candidate.roadmapId === roadmap.id && isVisibleVideo(candidate))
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

  const videoResponse = ({ liked: _liked, disliked: _disliked, ...rest }: StoredVideo) => rest

  function commentResponse(comment: StoredComment): CommentResponse {
    const { videoId: _videoId, parentId: _parentId, ...rest } = comment
    return {
      ...rest,
      text: comment.isDeleted ? removedCommentText : comment.text,
      replies: comments.filter((reply) => reply.parentId === comment.id).map(commentResponse),
    }
  }

  function addComment(videoId: number, parentId: number | null, text: string) {
    const comment: StoredComment = {
      id: nextId++,
      videoId,
      parentId,
      authorId: ada.id,
      authorUsername: ada.username,
      text,
      date: new Date().toISOString(),
      isDeleted: false,
    }
    comments.push(comment)
    return commentResponse(comment)
  }

  await page.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ status: 200, body: '' }))

  await routeApi(page, ({ route, method, path, body }) => {
    if (method === 'GET' && path === '/api/auth/me') {
      return signedIn ? route.fulfill({ json: session }) : problem(route, 401, 'Not signed in.')
    }
    if (method === 'GET' && path === '/api/roadmaps') {
      const roots = roadmaps.filter((roadmap) => roadmap.parentId === null && isVisibleRoadmap(roadmap)).sort(byPosition)
      return route.fulfill({ json: roots.map(roadmapResponse) })
    }
    const roadmapMatch = /^\/api\/roadmaps\/(\d+)$/.exec(path)
    if (method === 'GET' && roadmapMatch) {
      const roadmap = roadmaps.find((candidate) => candidate.id === Number(roadmapMatch[1]))
      return roadmap && isVisibleRoadmap(roadmap)
        ? route.fulfill({ json: roadmapResponse(roadmap) })
        : problem(route, 404, 'Roadmap not found.')
    }

    if (!signedIn) return undefined

    if (method === 'GET' && path === '/api/users/me') {
      return route.fulfill({
        json: {
          id: ada.id,
          username: ada.username,
          creationDate: '2026-01-10T12:00:00Z',
          teamId: null,
          isBannedFromVideos: bannedFromVideos,
          metrics: emptyMetrics,
          solved: [],
          tried: [],
        },
      })
    }

    if (method === 'POST' && path === '/api/videos') {
      if (bannedFromVideos) return problem(route, 403, 'You are banned from posting videos.')
      const input = body() as { url: string; title: string; durationSeconds: number; roadmapId: number }
      const siblingPositions = videos
        .filter((candidate) => candidate.roadmapId === input.roadmapId)
        .map((candidate) => candidate.position)
      const lastPosition = Math.max(-1, ...siblingPositions)
      const created: StoredVideo = {
        ...video(nextId++, input.roadmapId, lastPosition + 1, input.title, input.durationSeconds),
        url: input.url,
        likes: 0,
        dislikes: 0,
        authorId: ada.id,
        authorUsername: ada.username,
        status: 'Pending',
      }
      videos.push(created)
      return route.fulfill({ status: 201, json: videoResponse(created) })
    }

    const videoMatch = /^\/api\/videos\/(\d+)(\/questions|\/comments|\/like|\/dislike)?$/.exec(path)
    if (videoMatch) {
      const [, rawId, suffix] = videoMatch
      const target = videos.find((candidate) => candidate.id === Number(rawId))
      if (!target || !isVisibleVideo(target)) return problem(route, 404, 'Video not found.')
      if (method === 'GET' && suffix === undefined) return route.fulfill({ json: videoResponse(target) })
      if (method === 'GET' && suffix === '/questions') return route.fulfill({ json: [] })
      if (method === 'GET' && suffix === '/comments') {
        const roots = comments.filter((comment) => comment.videoId === target.id && comment.parentId === null)
        return route.fulfill({ json: roots.map(commentResponse) })
      }
      if (method === 'POST' && suffix === '/comments') {
        const { text } = body() as { text: string }
        return route.fulfill({ status: 201, json: addComment(target.id, null, text) })
      }
      if (method === 'POST' && (suffix === '/like' || suffix === '/dislike')) {
        const liked = suffix === '/like' ? !target.liked : false
        const disliked = suffix === '/dislike' ? !target.disliked : false
        target.likes += Number(liked) - Number(target.liked)
        target.dislikes += Number(disliked) - Number(target.disliked)
        Object.assign(target, { liked, disliked })
        return route.fulfill({ json: { likes: target.likes, dislikes: target.dislikes, liked, disliked } })
      }
      return undefined
    }

    const commentMatch = /^\/api\/comments\/(\d+)(\/replies)?$/.exec(path)
    if (commentMatch) {
      const [, rawId, suffix] = commentMatch
      const comment = comments.find((candidate) => candidate.id === Number(rawId))
      if (!comment) return problem(route, 404, 'Comment not found.')
      if (method === 'POST' && suffix === '/replies') {
        if (comment.isDeleted) return problem(route, 409, 'Cannot reply to a deleted comment.')
        const { text } = body() as { text: string }
        return route.fulfill({ status: 201, json: addComment(comment.videoId, comment.id, text) })
      }
      if (method === 'DELETE' && suffix === undefined) {
        if (comment.authorId !== ada.id) return problem(route, 403, 'Only the author or an admin can delete a comment.')
        comment.isDeleted = true
        return route.fulfill({ status: 204 })
      }
    }
    return undefined
  })
}

failOnUnmockedRequests()

const crumbs = (page: Page) => main(page).getByRole('navigation', { name: 'Trilha de navegação' })

const comments = (page: Page) => main(page).getByRole('region', { name: /Comentários/ })

test.describe('visitor at 1440 px', () => {
  test.use({ viewport: desktop })

  test('sees only open roadmaps, the visitor alert and the login link; a video row leads to login', async ({ page }) => {
    await mockApi(page, { signedIn: false })
    await page.goto('/trilhas')

    await expect(main(page).getByRole('heading', { level: 2 })).toHaveText(['Fundamentos'])
    await expect(main(page).getByRole('note')).toContainText('Você está como visitante')
    await expect(main(page).getByRole('link', { name: 'Entrar com GitHub' })).toHaveAttribute(
      'href',
      '/api/auth/login?returnUrl=%2Ftrilhas',
    )

    await main(page).getByRole('link', { name: 'Fundamentos' }).click()
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Fundamentos')
    await main(page).getByRole('link', { name: /Complexidade de algoritmos/ }).click()

    await expect(page).toHaveURL('/?returnUrl=%2Fvideos%2F10')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Treine para a Maratona com a equipe Epic Coders.')
  })
})

test.describe('learner at 1440 px', () => {
  test.use({ viewport: desktop })

  test('opens a subtrilha and a video, likes it, comments, replies and removes the comment', async ({ page }) => {
    await mockApi(page, { signedIn: true })
    await page.goto('/trilhas')

    await expect(main(page).getByRole('heading', { level: 2 })).toHaveText(['Fundamentos', 'Grafos'])
    await main(page).getByRole('heading', { name: 'Fundamentos' }).getByRole('link').click()
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Fundamentos')

    await main(page).getByRole('link', { name: /^Ordenação/ }).click()
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Ordenação')
    await expect(main(page).getByText('Subtrilha de Fundamentos.')).toBeVisible()
    await expect(crumbs(page).getByRole('link')).toHaveText(['Trilhas', 'Fundamentos'])
    await expect(crumbs(page).locator('[aria-current="page"]')).toHaveText('Ordenação')

    await main(page).getByRole('link', { name: /Merge sort/ }).click()
    await expect(page).toHaveURL('/videos/20')
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Merge sort')
    await expect(crumbs(page).getByRole('link')).toHaveText(['Trilhas', 'Fundamentos', 'Ordenação'])
    await expect(main(page).locator('iframe[title="Merge sort"]')).toHaveAttribute(
      'src',
      /^https:\/\/www\.youtube-nocookie\.com\/embed\//,
    )

    const like = main(page).getByRole('group', { name: 'Avaliação' }).getByRole('button', { name: /^Curtir/ })
    await expect(like).toHaveAttribute('aria-pressed', 'false')
    await expect(like).toHaveAccessibleName('Curtir, 3 curtidas')
    await like.click()
    await expect(like).toHaveAttribute('aria-pressed', 'true')
    await expect(like).toHaveAccessibleName('Curtir, 4 curtidas')

    const thread = comments(page)
    const brunoComment = thread.locator('article.ec-comment').filter({ hasText: 'Ótima explicação do merge.' })
    await expect(brunoComment.getByRole('button')).toHaveText(['Responder'])

    await thread.getByLabel('Novo comentário').fill('Qual a complexidade de memória?')
    await thread.getByRole('button', { name: 'Publicar comentário' }).click()
    await expect(toast(page, 'Comentário publicado')).toHaveClass(/ec-b-success/)
    const ownComment = thread.locator('article.ec-comment').filter({ hasText: 'Qual a complexidade de memória?' })
    await expect(ownComment.locator('.ec-comment__name')).toHaveText('@ada')
    await expect(thread.getByLabel('Novo comentário')).toHaveValue('')

    const replyButton = ownComment.getByRole('button', { name: 'Responder' })
    await replyButton.click()
    await expect(replyButton).toHaveAttribute('aria-expanded', 'true')
    const replyField = thread.getByLabel('Resposta para @ada')
    await expect(replyField).toBeFocused()
    await ownComment.getByRole('button', { name: 'Cancelar' }).click()
    await expect(replyField).toBeHidden()
    await expect(replyButton).toBeFocused()

    await replyButton.click()
    await replyField.fill('O(n) extra.')
    await thread.getByRole('button', { name: 'Publicar resposta' }).click()
    await expect(toast(page, 'Resposta publicada')).toBeVisible()
    await expect(ownComment.locator('.ec-replies')).toContainText('O(n) extra.')

    const removeButton = ownComment.getByRole('button', { name: 'Remover' }).first()
    await removeButton.click()
    const dialog = page.getByRole('dialog', { name: 'Remover comentário?' })
    await expect(dialog).toContainText('As respostas continuam visíveis.')
    await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(dialog.getByRole('button', { name: 'Remover comentário' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(removeButton).toBeFocused()

    await removeButton.click()
    await dialog.getByRole('button', { name: 'Remover comentário' }).click()
    await expect(toast(page, 'Comentário removido')).toBeVisible()

    const removedComment = thread.locator('article.ec-comment--removed')
    await expect(removedComment.locator(':scope > div > .ec-comment__text')).toHaveText(removedCommentText)
    await expect(removedComment.locator(':scope > div > .ec-comment__meta .ec-comment__name')).toHaveCount(0)
    await expect(removedComment.locator('.ec-replies')).toContainText('O(n) extra.')
    await expect(removedComment.locator('.ec-replies').getByRole('button', { name: 'Remover' })).toBeVisible()
  })

  test('the upload form shows the duration error, then submits and lands on the pending video', async ({ page }) => {
    await mockApi(page, { signedIn: true })
    await page.goto('/trilhas/2')

    await main(page).getByRole('link', { name: 'Enviar vídeo' }).click()
    await expect(page).toHaveURL('/trilhas/enviar?trilha=2')
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Enviar vídeo')
    await expect(main(page).getByLabel('Trilha', { exact: true })).toHaveValue('2')

    await main(page).getByLabel('URL do YouTube').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
    await main(page).getByLabel('Título').fill('Counting sort')
    const duration = main(page).getByLabel('Duração')
    await duration.fill('doze minutos')
    await main(page).getByRole('button', { name: 'Enviar para aprovação' }).click()

    await expect(duration).toHaveAttribute('aria-invalid', 'true')
    await expect(duration).toHaveAccessibleDescription('Use o formato mm:ss (ex.: 11:20).')

    await duration.fill('12:30')
    await main(page).getByRole('button', { name: 'Enviar para aprovação' }).click()

    await expect(page).toHaveURL('/videos/200')
    await expect(toast(page, 'Vídeo enviado para aprovação')).toHaveClass(/ec-b-success/)
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Counting sort')
    await expect(main(page).getByText('Pendente de aprovação')).toBeVisible()
    await expect(main(page).getByText('visível só para você')).toBeVisible()
    await expect(crumbs(page).getByRole('link')).toHaveText(['Trilhas', 'Fundamentos', 'Ordenação'])
  })

  test('a banned user sees that uploads are blocked', async ({ page }) => {
    await mockApi(page, { signedIn: true, bannedFromVideos: true })
    await page.goto('/trilhas/enviar')

    await expect(main(page).getByRole('heading', { name: 'Você não pode enviar vídeos' })).toBeVisible()
    await expect(main(page).getByRole('link', { name: 'Voltar às trilhas' })).toHaveAttribute('href', '/trilhas')
    await expect(main(page).getByLabel('URL do YouTube')).toHaveCount(0)
  })
})

test.describe('video at 390 px', () => {
  test.use({ viewport: mobile })

  test('the topbar shows Voltar and the title', async ({ page }) => {
    await mockApi(page, { signedIn: true })
    await page.goto('/videos/20')

    const topbar = page.locator('header.ec-topbar')
    await expect(topbar.getByRole('link', { name: 'Voltar' })).toHaveAttribute('href', '/trilhas/2')
    await expect(topbar).toContainText('Merge sort')
    await expect(main(page).locator('.ec-player')).toBeInViewport()
  })
})
