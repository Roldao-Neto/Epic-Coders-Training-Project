import { questionOrigin, questionStatusOf } from '@/components/questionStatus'
import { ptBR } from '@/i18n/pt-BR'

const profile = {
  solved: [{ id: 1, title: 'Labirinto do Calouro' }],
  tried: [
    { id: 2, title: 'Ilhas no mapa', lastVerdict: 'WrongAnswer' as const },
    { id: 3, title: 'Menor número de saltos', lastVerdict: null },
  ],
}

test('a solved question wins over any attempt', () => {
  const solvedAfterTrying = { ...profile, tried: [...profile.tried, { id: 1, title: 'x', lastVerdict: 'TimeLimit' as const }] }
  expect(questionStatusOf(solvedAfterTrying, 1)).toEqual({ kind: 'solved' })
})

test('a tried question carries its last verdict, possibly null', () => {
  expect(questionStatusOf(profile, 2)).toEqual({ kind: 'tried', lastVerdict: 'WrongAnswer' })
  expect(questionStatusOf(profile, 3)).toEqual({ kind: 'tried', lastVerdict: null })
})

test('a question without attempts is untried', () => {
  expect(questionStatusOf(profile, 99)).toEqual({ kind: 'untried' })
})

test('the origin is Autoral for internal questions and the host for external ones', () => {
  expect(questionOrigin({ isExternal: false, questionPath: 'statements/maze.pdf' })).toBe(ptBR.badges.authored)
  const codeforces = 'https://www.codeforces.com/problemset/problem/1365/D'
  expect(questionOrigin({ isExternal: true, questionPath: codeforces })).toBe('codeforces.com')
  expect(questionOrigin({ isExternal: true, questionPath: 'not a url' })).toBe('not a url')
})
