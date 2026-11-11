import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { Comment, Me } from '@/api/types'
import { CommentThread, commentTextMaxLength } from '@/components/CommentThread'
import { ptBR } from '@/i18n/pt-BR'
import { mockFetch, sentJson, type FetchRoutes } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { findToast } from '@/test/toasts'

const labels = ptBR.comments
const removeLabels = ptBR.dialogs.removeComment
const now = new Date('2026-11-11T12:00:00Z')
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3600 * 1000).toISOString()

const marina: Me = { id: 1, username: 'marinaalves', email: 'marina@example.com', role: 'user', githubName: null }
const admin: Me = { id: 50, username: 'prof', email: 'prof@example.com', role: 'admin', githubName: null }

const comment = (id: number, authorId: number, authorUsername: string, text: string, overrides: Partial<Comment> = {}): Comment => ({
  id,
  authorId,
  authorUsername,
  text,
  date: hoursAgo(1),
  isDeleted: false,
  replies: [],
  ...overrides,
})

const deepest = comment(4, 3, 'rafasouza', 'Marca ao empilhar.', { date: hoursAgo(1) })
const middle = comment(3, 1, 'marinaalves', 'Porque o vértice entra várias vezes.', { date: hoursAgo(2), replies: [deepest] })
const top = comment(2, 2, 'brunan', 'Por que marcar antes da fila?', { date: hoursAgo(4), replies: [middle] })
const orphanReply = comment(6, 4, 'tkato', 'Lista de adjacência implícita.', { date: hoursAgo(26) })
const removed = comment(5, 2, 'brunan', '[comentário removido]', {
  date: hoursAgo(30),
  isDeleted: true,
  replies: [orphanReply],
})
const thread = [top, removed]

const listRoute = (comments: Comment[] | Comment[][]): FetchRoutes => ({
  'GET /api/videos/8/comments': Array.isArray(comments[0])
    ? (comments as Comment[][]).map((body) => ({ status: 200, body }))
    : { status: 200, body: comments },
})

function renderThread(viewer: Me, routes: FetchRoutes) {
  const fetchResult = mockFetch(routes)
  renderWithProviders(<CommentThread videoId={8} viewer={viewer} />)
  return fetchResult
}

const articleOf = (text: string) => {
  const article = screen.getByText(text).closest('article')
  if (!article) throw new Error(`"${text}" is not inside a comment`)
  return article
}

const ownActions = (article: HTMLElement) =>
  within(article.querySelector<HTMLElement>(':scope > div > .ec-comment__actions') ?? document.createElement('div'))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(now)
})

afterEach(() => vi.useRealTimers())

test('renders the reply tree with handles, relative time and a heading count', async () => {
  renderThread(marina, listRoute(thread))

  const heading = await screen.findByRole('heading', { level: 2, name: `${labels.title} 4` })
  expect(within(heading).getByText('4')).toHaveClass('ec-mono')
  await screen.findByText(deepest.text)

  const topArticle = articleOf(top.text)
  const middleArticle = articleOf(middle.text)
  const deepestArticle = articleOf(deepest.text)
  expect(topArticle.querySelector(':scope > div > .ec-replies')).toContainElement(middleArticle)
  expect(middleArticle.querySelector(':scope > div > .ec-replies')).toContainElement(deepestArticle)
  expect(within(topArticle).getAllByText('@brunan')[0]).toHaveClass('ec-comment__name')
  expect(topArticle.querySelector('.ec-avatar')).toHaveTextContent('BR')
  expect(within(topArticle).getByText('há 4 h')).toHaveAttribute('datetime', top.date)
  expect(within(deepestArticle).getByText('há 1 h')).toBeInTheDocument()
})

test('a removed comment keeps its replies but shows no name or actions', async () => {
  renderThread(marina, listRoute(thread))

  await screen.findByText(removed.text)
  const removedArticle = articleOf(removed.text)
  expect(removedArticle).toHaveClass('ec-comment--removed')
  expect(removedArticle.querySelector(':scope > .ec-avatar')).toHaveTextContent(labels.removedAvatar)
  expect(removedArticle.querySelector(':scope > div > .ec-comment__meta .ec-comment__name')).toBeNull()
  expect(removedArticle.querySelector(':scope > div > .ec-comment__actions')).toBeNull()
  expect(removedArticle.querySelector(':scope > div > .ec-comment__meta')).toHaveTextContent(/^há 1 dia$/)
  expect(removedArticle.querySelector(':scope > div > .ec-replies')).toContainElement(articleOf(orphanReply.text))
})

test('remove is offered only to the author, and to admins on every comment', async () => {
  renderThread(marina, listRoute(thread))
  await screen.findByText(top.text)
  expect(ownActions(articleOf(middle.text)).queryByRole('button', { name: labels.remove })).not.toBeNull()
  expect(ownActions(articleOf(top.text)).queryByRole('button', { name: labels.remove })).toBeNull()
  expect(ownActions(articleOf(deepest.text)).queryByRole('button', { name: labels.remove })).toBeNull()
  expect(ownActions(articleOf(top.text)).getByRole('button', { name: labels.reply })).toBeInTheDocument()
})

test('admins can remove any visible comment', async () => {
  renderThread(admin, listRoute(thread))
  await screen.findByText(top.text)
  expect(screen.getAllByRole('button', { name: labels.remove })).toHaveLength(4)
})

test('publishing sends the trimmed text, clears the field and refreshes the thread', async () => {
  const created = comment(9, 1, 'marinaalves', 'Valeu!', { date: now.toISOString() })
  const { calls } = renderThread(marina, {
    ...listRoute([[], [created]]),
    'POST /api/videos/8/comments': { status: 201, body: created },
  })

  const field = await screen.findByRole('textbox', { name: labels.newLabel })
  fireEvent.change(field, { target: { value: '  Valeu!  ' } })
  fireEvent.click(screen.getByRole('button', { name: labels.publish }))

  await findToast(ptBR.toasts.commentPublished)
  expect(sentJson(calls('POST /api/videos/8/comments')[0])).toEqual({ text: 'Valeu!' })
  expect(await screen.findByText('Valeu!')).toBeInTheDocument()
  expect(screen.getByText(ptBR.relativeTime.now)).toBeInTheDocument()
  expect(field).toHaveValue('')
})

test('blank or too long text shows an inline error and sends nothing', async () => {
  const { calls } = renderThread(marina, listRoute([]))

  const field = await screen.findByRole('textbox', { name: labels.newLabel })
  expect(await screen.findByText(labels.empty)).toBeInTheDocument()
  fireEvent.change(field, { target: { value: '   ' } })
  fireEvent.click(screen.getByRole('button', { name: labels.publish }))
  expect(await screen.findByText(labels.validation.required)).toBeInTheDocument()
  expect(field).toHaveAttribute('aria-invalid', 'true')
  expect(field).toHaveAccessibleDescription(labels.validation.required)

  fireEvent.change(field, { target: { value: 'a'.repeat(commentTextMaxLength + 1) } })
  fireEvent.click(screen.getByRole('button', { name: labels.publish }))
  expect(await screen.findByText(labels.validation.tooLong(commentTextMaxLength))).toBeInTheDocument()
  expect(calls('POST /api/videos/8/comments')).toHaveLength(0)
})

test('reply opens an inline form with focus, posts the trimmed text to the parent, closes and refocuses its button', async () => {
  const reply = comment(10, 1, 'marinaalves', 'Entendi.', { date: now.toISOString() })
  const { calls } = renderThread(marina, {
    ...listRoute([thread, [{ ...top, replies: [middle, reply] }, removed]]),
    'POST /api/comments/2/replies': { status: 201, body: reply },
  })

  await screen.findByText(top.text)
  const replyButton = ownActions(articleOf(top.text)).getByRole('button', { name: labels.reply })
  fireEvent.click(replyButton)
  const replyField = screen.getByRole('textbox', { name: labels.replyLabel('brunan') })
  await waitFor(() => expect(replyField).toHaveFocus())
  expect(replyButton).toHaveAttribute('aria-expanded', 'true')

  fireEvent.change(replyField, { target: { value: ' Entendi. ' } })
  fireEvent.click(screen.getByRole('button', { name: labels.publishReply }))

  await findToast(ptBR.toasts.replyPublished)
  expect(sentJson(calls('POST /api/comments/2/replies')[0])).toEqual({ text: 'Entendi.' })
  expect(await screen.findByText('Entendi.')).toBeInTheDocument()
  expect(screen.queryByRole('textbox', { name: labels.replyLabel('brunan') })).toBeNull()
  await waitFor(() => expect(replyButton).toHaveFocus())
})

test('cancel closes the reply form and returns focus to its button', async () => {
  renderThread(marina, listRoute(thread))
  await screen.findByText(top.text)
  const replyButton = ownActions(articleOf(top.text)).getByRole('button', { name: labels.reply })
  fireEvent.click(replyButton)
  fireEvent.click(screen.getByRole('button', { name: labels.cancelReply }))
  expect(screen.queryByRole('textbox', { name: labels.replyLabel('brunan') })).toBeNull()
  expect(replyButton).toHaveFocus()
})

test('remove asks for confirmation, sends DELETE, refreshes and focuses the thread heading', async () => {
  const removedMiddle = { ...middle, text: '[comentário removido]', isDeleted: true }
  const { calls } = renderThread(marina, {
    ...listRoute([thread, [{ ...top, replies: [removedMiddle] }, removed]]),
    'DELETE /api/comments/3': { status: 204 },
  })

  await screen.findByText(middle.text)
  fireEvent.click(ownActions(articleOf(middle.text)).getByRole('button', { name: labels.remove }))
  const dialog = screen.getByRole('dialog', { name: removeLabels.title })
  expect(dialog).toHaveAccessibleDescription(removeLabels.text)
  fireEvent.click(within(dialog).getByRole('button', { name: removeLabels.confirm }))

  await findToast(ptBR.toasts.commentRemoved)
  expect(calls('DELETE /api/comments/3')).toHaveLength(1)
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  const heading = await screen.findByRole('heading', { level: 2, name: `${labels.title} 3` })
  expect(screen.getByText(deepest.text)).toBeInTheDocument()
  await waitFor(() => expect(heading).toHaveFocus())
})

test('a failed remove keeps the dialog open with the error inline', async () => {
  renderThread(marina, {
    ...listRoute(thread),
    'DELETE /api/comments/3': {
      status: 409,
      body: { title: 'Conflict', detail: 'The comment is already deleted.', status: 409 },
    },
  })

  await screen.findByText(middle.text)
  fireEvent.click(ownActions(articleOf(middle.text)).getByRole('button', { name: labels.remove }))
  const dialog = screen.getByRole('dialog', { name: removeLabels.title })
  fireEvent.click(within(dialog).getByRole('button', { name: removeLabels.confirm }))
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('The comment is already deleted.')
})
