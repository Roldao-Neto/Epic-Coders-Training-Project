import type { Question } from '@/api/types'

export type QuestionFilters = { search: string; authored: boolean; recommended: boolean; withVideo: boolean }

export type QuestionChip = 'authored' | 'recommended' | 'withVideo'

export const questionChips: QuestionChip[] = ['authored', 'recommended', 'withVideo']

export const noQuestionFilters: QuestionFilters = { search: '', authored: false, recommended: false, withVideo: false }

const combiningMarks = /\p{M}/gu

export function searchKey(text: string): string {
  return text.normalize('NFD').replace(combiningMarks, '').toLocaleLowerCase('pt-BR').trim()
}

type FilterableQuestion = Pick<Question, 'title' | 'isExternal' | 'videoSolutionId'>

function matchesKind(question: FilterableQuestion, { authored, recommended }: QuestionFilters): boolean {
  if (!authored && !recommended) return true
  return question.isExternal ? recommended : authored
}

export function filterQuestions<T extends FilterableQuestion>(questions: T[], filters: QuestionFilters): T[] {
  const search = searchKey(filters.search)
  return questions.filter(
    (question) =>
      matchesKind(question, filters) &&
      (!filters.withVideo || question.videoSolutionId !== null) &&
      searchKey(question.title).includes(search),
  )
}
