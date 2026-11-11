import type { Question } from '@/api/types'
import { profileQuestionRows } from '@/components/profileQuestions'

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
  question(4, true, 'https://codeforces.com/problemset/problem/1365/D'),
]

test('joins the origin of each listed question, keeping the API order and titles', () => {
  expect(profileQuestionRows(profile, questions)).toEqual({
    solved: [
      { id: 1, title: 'Labirinto do Calouro', origin: 'Autoral' },
      { id: 4, title: 'Ilhas no mapa', origin: 'codeforces.com' },
    ],
    tried: [
      { id: 2, title: 'Fila do bandejão', lastVerdict: 'TimeLimit', origin: 'Autoral' },
      { id: 3, title: 'Vetor de bits', lastVerdict: null },
    ],
  })
})

test('omits the origin of a question missing from the list', () => {
  const { tried } = profileQuestionRows(profile, questions)
  expect(tried[1]).not.toHaveProperty('origin')
})

test('without the questions list every row has no origin', () => {
  const rows = profileQuestionRows(profile)
  expect([...rows.solved, ...rows.tried].some((row) => 'origin' in row)).toBe(false)
  expect(rows.tried.map((row) => row.lastVerdict)).toEqual(['TimeLimit', null])
})
