import type { Question, UserProfile, Verdict } from '@/api/types'
import { ptBR } from '@/i18n/pt-BR'

export type QuestionStatus =
  | { kind: 'solved' }
  | { kind: 'tried'; lastVerdict: Verdict | null }
  | { kind: 'untried' }

export function questionStatusOf(
  profile: Pick<UserProfile, 'solved' | 'tried'>,
  questionId: number,
): QuestionStatus {
  if (profile.solved.some((question) => question.id === questionId)) return { kind: 'solved' }
  const tried = profile.tried.find((question) => question.id === questionId)
  return tried ? { kind: 'tried', lastVerdict: tried.lastVerdict } : { kind: 'untried' }
}

const leadingWww = /^www\./

export function questionOrigin(question: Pick<Question, 'isExternal' | 'questionPath'>): string {
  if (!question.isExternal) return ptBR.badges.authored
  try {
    return new URL(question.questionPath).hostname.replace(leadingWww, '')
  } catch {
    return question.questionPath
  }
}
