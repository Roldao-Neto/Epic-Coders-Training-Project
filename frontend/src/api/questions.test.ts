import { mockFetch, sentJson } from '@/test/fetchMock'
import { ApiError } from './http'
import {
  createQuestion,
  deleteQuestion,
  dislikeQuestion,
  getQuestion,
  getQuestionMetrics,
  likeQuestion,
  linkQuestionVideo,
  listQuestions,
  recordAttempt,
  updateQuestion,
} from './questions'
import type { Metric, Question, QuestionInput } from './types'

const question: Question = {
  id: 2,
  title: 'Labirinto',
  isExternal: true,
  questionPath: 'https://codeforces.com/problemset/problem/1/A',
  solutionPath: null,
  authorId: 7,
  authorUsername: 'ada',
  videoSolutionId: 8,
  likes: 3,
  dislikes: 0,
}

const metrics: Metric = {
  attempts: 4,
  accepted: 1,
  wrongAnswer: 2,
  timeLimit: 1,
  memoryLimit: 0,
  runtimeError: 0,
  compilationError: 0,
  idlenessLimitExceeded: 0,
  securityViolation: 0,
}

const questionInput: QuestionInput = {
  title: 'Labirinto',
  isExternal: true,
  questionPath: question.questionPath,
  solutionPath: null,
}

test('listQuestions, getQuestion and getQuestionMetrics read questions', async () => {
  mockFetch({
    'GET /api/questions': { status: 200, body: [question] },
    'GET /api/questions/2': { status: 200, body: question },
    'GET /api/questions/2/metrics': { status: 200, body: metrics },
  })

  await expect(listQuestions()).resolves.toEqual([question])
  await expect(getQuestion(2)).resolves.toEqual(question)
  await expect(getQuestionMetrics(2)).resolves.toEqual(metrics)
})

test('likeQuestion and dislikeQuestion post without a body and return the reaction', async () => {
  const liked = { likes: 4, dislikes: 0, liked: true, disliked: false }
  const disliked = { likes: 3, dislikes: 1, liked: false, disliked: true }
  const { calls } = mockFetch({
    'POST /api/questions/2/like': { status: 200, body: liked },
    'POST /api/questions/2/dislike': { status: 200, body: disliked },
  })

  await expect(likeQuestion(2)).resolves.toEqual(liked)
  await expect(dislikeQuestion(2)).resolves.toEqual(disliked)
  expect(calls('POST /api/questions/2/dislike')[0][1]?.body).toBeUndefined()
})

test('recordAttempt posts the verdict and returns the status', async () => {
  const { calls } = mockFetch({ 'POST /api/questions/2/attempts': { status: 200, body: { solved: false, tried: true } } })

  await expect(recordAttempt(2, 'WrongAnswer')).resolves.toEqual({ solved: false, tried: true })
  expect(sentJson(calls('POST /api/questions/2/attempts')[0])).toEqual({ verdict: 'WrongAnswer' })
})

test('createQuestion posts the input and returns the 201 body', async () => {
  const { calls } = mockFetch({ 'POST /api/questions': { status: 201, body: question } })

  await expect(createQuestion(questionInput)).resolves.toEqual(question)
  expect(sentJson(calls('POST /api/questions')[0])).toEqual(questionInput)
})

test('updateQuestion puts every field', async () => {
  const internal = { ...questionInput, isExternal: false, questionPath: 'q/labirinto.pdf', solutionPath: 's/labirinto.cpp' }
  const { calls } = mockFetch({ 'PUT /api/questions/2': { status: 200, body: { ...question, ...internal } } })

  await expect(updateQuestion(2, internal)).resolves.toMatchObject(internal)
  expect(sentJson(calls('PUT /api/questions/2')[0])).toEqual(internal)
})

test('linkQuestionVideo puts the video id, and null to unlink', async () => {
  const { calls } = mockFetch({
    'PUT /api/questions/2/video': [
      { status: 200, body: question },
      { status: 200, body: { ...question, videoSolutionId: null } },
    ],
  })

  await expect(linkQuestionVideo(2, 8)).resolves.toEqual(question)
  await expect(linkQuestionVideo(2, null)).resolves.toMatchObject({ videoSolutionId: null })
  const [linkCall, unlinkCall] = calls('PUT /api/questions/2/video')
  expect(sentJson(linkCall)).toEqual({ videoId: 8 })
  expect(sentJson(unlinkCall)).toEqual({ videoId: null })
})

test('deleteQuestion resolves on 204', async () => {
  const { calls } = mockFetch({ 'DELETE /api/questions/2': { status: 204 } })

  await expect(deleteQuestion(2)).resolves.toBeUndefined()
  expect(calls('DELETE /api/questions/2')).toHaveLength(1)
})

test('a 403 problem on attempt and a 404 on get surface as ApiError', async () => {
  mockFetch({
    'POST /api/questions/2/attempts': {
      status: 403,
      body: { title: 'Forbidden', detail: 'Admins cannot record attempts.', status: 403 },
    },
    'GET /api/questions/9': { status: 404, body: { title: 'Not Found', detail: 'Question not found.', status: 404 } },
  })

  const error = await recordAttempt(2, 'Accepted').catch((caught: unknown) => caught)

  expect(error).toBeInstanceOf(ApiError)
  expect(error).toMatchObject({ status: 403, detail: 'Admins cannot record attempts.' })
  await expect(getQuestion(9)).rejects.toMatchObject({ status: 404, detail: 'Question not found.' })
})
