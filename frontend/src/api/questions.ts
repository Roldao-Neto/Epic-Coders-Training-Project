import { apiFetch } from './http'
import type { AttemptResult, Metric, Question, QuestionInput, Reaction, Verdict } from './types'

const questionsPath = '/api/questions'
const questionPath = (id: number) => `${questionsPath}/${id}`

export function listQuestions(): Promise<Question[]> {
  return apiFetch<Question[]>(questionsPath)
}

export function getQuestion(id: number): Promise<Question> {
  return apiFetch<Question>(questionPath(id))
}

export function getQuestionMetrics(id: number): Promise<Metric> {
  return apiFetch<Metric>(`${questionPath(id)}/metrics`)
}

export function likeQuestion(id: number): Promise<Reaction> {
  return apiFetch<Reaction>(`${questionPath(id)}/like`, { method: 'POST' })
}

export function dislikeQuestion(id: number): Promise<Reaction> {
  return apiFetch<Reaction>(`${questionPath(id)}/dislike`, { method: 'POST' })
}

export function recordAttempt(id: number, verdict: Verdict): Promise<AttemptResult> {
  return apiFetch<AttemptResult>(`${questionPath(id)}/attempts`, { method: 'POST', json: { verdict } })
}

export function createQuestion(input: QuestionInput): Promise<Question> {
  return apiFetch<Question>(questionsPath, { method: 'POST', json: input })
}

export function updateQuestion(id: number, input: QuestionInput): Promise<Question> {
  return apiFetch<Question>(questionPath(id), { method: 'PUT', json: input })
}

export function linkQuestionVideo(id: number, videoId: number | null): Promise<Question> {
  return apiFetch<Question>(`${questionPath(id)}/video`, { method: 'PUT', json: { videoId } })
}

export function deleteQuestion(id: number): Promise<void> {
  return apiFetch<void>(questionPath(id), { method: 'DELETE' })
}
