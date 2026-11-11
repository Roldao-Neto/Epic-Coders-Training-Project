import {
  filterQuestions,
  noQuestionFilters,
  searchKey,
  type QuestionFilters,
} from '@/components/questionFilters'

const question = (title: string, isExternal: boolean, videoSolutionId: number | null) => ({
  title,
  isExternal,
  videoSolutionId,
})

const authoredWithVideo = question('Soma de subconjuntos', false, 5)
const authoredPlain = question('Fila do bandejão', false, null)
const externalWithVideo = question('Watermelon', true, 7)
const externalPlain = question('Árvore de segmentos', true, null)
const all = [authoredWithVideo, authoredPlain, externalWithVideo, externalPlain]

const filtered = (overrides: Partial<QuestionFilters>) => filterQuestions(all, { ...noQuestionFilters, ...overrides })

test('searchKey ignores case, accents and surrounding spaces', () => {
  expect(searchKey('  Árvore BANDEJÃO ')).toBe('arvore bandejao')
})

test('no filters keep every question', () => {
  expect(filtered({})).toEqual(all)
})

test('kind chips combine as a union and none pressed means both', () => {
  expect(filtered({ authored: true })).toEqual([authoredWithVideo, authoredPlain])
  expect(filtered({ recommended: true })).toEqual([externalWithVideo, externalPlain])
  expect(filtered({ authored: true, recommended: true })).toEqual(all)
})

test('the video chip intersects with the kind chips', () => {
  expect(filtered({ withVideo: true })).toEqual([authoredWithVideo, externalWithVideo])
  expect(filtered({ withVideo: true, recommended: true })).toEqual([externalWithVideo])
})

test('search matches the title without case or accents', () => {
  expect(filtered({ search: 'ARVORE' })).toEqual([externalPlain])
  expect(filtered({ search: 'bandejao', recommended: true })).toEqual([])
})
