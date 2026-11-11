import type { Question, UserProfile, Verdict } from '@/api/types'
import { questionOrigin } from '@/components/questionStatus'

export type SolvedRow = { id: number; title: string; origin?: string }
export type TriedRow = SolvedRow & { lastVerdict: Verdict | null }
export type ProfileQuestionRows = { solved: SolvedRow[]; tried: TriedRow[] }

export function profileQuestionRows(
  profile: Pick<UserProfile, 'solved' | 'tried'>,
  questions?: Question[],
): ProfileQuestionRows {
  const questionsById = new Map(questions?.map((question) => [question.id, question]))
  const originOf = (id: number) => {
    const question = questionsById.get(id)
    return question ? { origin: questionOrigin(question) } : {}
  }
  return {
    solved: profile.solved.map(({ id, title }) => ({ id, title, ...originOf(id) })),
    tried: profile.tried.map(({ id, title, lastVerdict }) => ({ id, title, lastVerdict, ...originOf(id) })),
  }
}
