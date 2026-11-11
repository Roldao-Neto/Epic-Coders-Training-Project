import { fireEvent, waitFor, within } from '@testing-library/react'
import type { Question } from '@/api/types'
import { ProfileQuestionLists } from '@/components/ProfileQuestionLists'
import { mockFetch } from '@/test/fetchMock'
import { renderWithProviders } from '@/test/renderWithProviders'

const profile = {
  solved: [
    { id: 1, title: 'Labirinto do Calouro' },
    { id: 4, title: 'Ilhas no mapa' },
  ],
  tried: [
    { id: 2, title: 'Fila do bandejão', lastVerdict: 'TimeLimit' as const },
    { id: 3, title: 'Vetor de bits', lastVerdict: null },
  ],
}

function question(id: number, isExternal: boolean, questionPath: string): Question {
  return {
    id,
    title: `Questão ${id}`,
    isExternal,
    questionPath,
    solutionPath: null,
    authorId: null,
    authorUsername: null,
    videoSolutionId: null,
    likes: 0,
    dislikes: 0,
  }
}

const questions = [
  question(1, false, 'statements/maze.pdf'),
  question(2, false, 'statements/queue.pdf'),
  question(3, true, 'https://atcoder.jp/contests/abc147/tasks/abc147_c'),
  question(4, true, 'https://www.codeforces.com/problemset/problem/1365/D'),
]

const questionsOk = { 'GET /api/questions': { status: 200, body: questions } }

function renderLists(listedProfile = profile) {
  const { queryClient } = renderWithProviders(<ProfileQuestionLists profile={listedProfile} />)
  const desktop = document.querySelector<HTMLElement>('.ec-hide-m')!
  const mobile = document.querySelector<HTMLElement>('.ec-show-m')!
  return { desktop, mobile, queryClient }
}

function sectionTitled(container: HTMLElement, title: string) {
  return within(container).getByRole('heading', { level: 2, name: title }).closest('section')!
}

test('desktop shows both lists as sections with links, verdicts and origins', async () => {
  mockFetch(questionsOk)
  const { desktop } = renderLists()
  const solved = sectionTitled(desktop, 'Questões resolvidas')
  const tried = sectionTitled(desktop, 'Questões tentadas')
  expect(desktop).toContainElement(solved)
  expect(desktop).toContainElement(tried)

  const maze = within(solved).getByRole('link', { name: /Labirinto do Calouro/ })
  expect(maze).toHaveClass('ec-li')
  expect(maze).toHaveAttribute('href', '/questoes/1')
  expect(within(maze).getByText('Labirinto do Calouro')).toHaveClass('ec-li__title', 'app-option-title')
  expect(await within(maze).findByText('Autoral')).toHaveClass('ec-li__meta')
  expect(within(maze).getByText('AC')).toBeInTheDocument()
  const islands = within(solved).getByRole('link', { name: /Ilhas no mapa/ })
  expect(within(islands).getByText('codeforces.com')).toBeInTheDocument()

  const queue = within(tried).getByRole('link', { name: /Fila do bandejão/ })
  expect(queue).toHaveAttribute('href', '/questoes/2')
  expect(within(queue).getByText('TLE')).toBeInTheDocument()
  expect(within(queue).queryByText('Tentada')).not.toBeInTheDocument()
  const bits = within(tried).getByRole('link', { name: /Vetor de bits/ })
  expect(within(bits).getByText('Tentada')).toHaveClass('ec-cap')
  expect(within(bits).getByText('atcoder.jp')).toBeInTheDocument()
  expect(within(tried).queryByText('AC')).not.toBeInTheDocument()
})

test('mobile shows the same rows as tabs with counts, switched with the arrow keys', async () => {
  mockFetch(questionsOk)
  const { mobile } = renderLists()
  expect(within(mobile).queryByRole('heading')).not.toBeInTheDocument()
  within(mobile).getByRole('tablist', { name: 'Questões do perfil' })
  const solvedTab = within(mobile).getByRole('tab', { name: 'Resolvidas 2' })
  const triedTab = within(mobile).getByRole('tab', { name: 'Tentadas 2' })
  expect(solvedTab).toHaveAttribute('aria-selected', 'true')

  const solvedPanel = within(mobile).getByRole('tabpanel')
  expect(within(solvedPanel).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
    '/questoes/1',
    '/questoes/4',
  ])
  expect(await within(solvedPanel).findByText('codeforces.com')).toHaveClass('ec-li__meta')
  expect(within(solvedPanel).getAllByText('AC')).toHaveLength(2)

  solvedTab.focus()
  fireEvent.keyDown(solvedTab, { key: 'ArrowRight' })
  await waitFor(() => expect(triedTab).toHaveAttribute('aria-selected', 'true'))
  const triedPanel = within(mobile).getByRole('tabpanel')
  expect(within(triedPanel).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
    '/questoes/2',
    '/questoes/3',
  ])
  expect(within(triedPanel).getByText('TLE')).toBeInTheDocument()
  expect(within(triedPanel).getByText('Tentada')).toBeInTheDocument()
})

test('empty lists show their texts in both layouts', async () => {
  mockFetch(questionsOk)
  const { desktop, mobile, queryClient } = renderLists({ solved: [], tried: [] })
  expect(within(desktop).getByText('Nenhuma questão resolvida ainda.')).toBeInTheDocument()
  expect(within(desktop).getByText('Nenhuma questão tentada ainda.')).toBeInTheDocument()
  expect(within(desktop).queryByRole('list')).not.toBeInTheDocument()
  within(mobile).getByRole('tab', { name: 'Resolvidas 0' })
  within(mobile).getByRole('tab', { name: 'Tentadas 0' })
  expect(within(mobile).getByRole('tabpanel')).toHaveTextContent('Nenhuma questão resolvida ainda.')
  await waitFor(() => expect(queryClient.getQueryState(['questions'])?.status).toBe('success'))
})

test('a questions error keeps the rows without meta', async () => {
  mockFetch({ 'GET /api/questions': { status: 500, body: { title: 'Erro' } } })
  const { desktop, queryClient } = renderLists()
  await waitFor(() => expect(queryClient.getQueryState(['questions'])?.status).toBe('error'))
  expect(within(desktop).getAllByRole('link')).toHaveLength(4)
  expect(document.querySelector('.ec-li__meta')).toBeNull()
  expect(within(desktop).getAllByText('AC')).toHaveLength(2)
})
