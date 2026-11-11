export type Role = 'user' | 'admin'

export type Me = {
  id: number
  username: string
  email: string
  role: Role
  githubName: string | null
}

export type Member = { id: number; username: string }

export type Team = {
  id: number
  name: string
  creationDate: string
  creatorId: number
  managerId: number
  members: Member[]
}

export type StudyGroup = {
  id: number
  name: string
  creatorId: number
  managerId: number
  members: Member[]
}

export type Metric = {
  attempts: number
  accepted: number
  wrongAnswer: number
  timeLimit: number
  memoryLimit: number
  runtimeError: number
  compilationError: number
  idlenessLimitExceeded: number
  securityViolation: number
}

export type Verdict =
  | 'Accepted'
  | 'WrongAnswer'
  | 'TimeLimit'
  | 'MemoryLimit'
  | 'RuntimeError'
  | 'CompilationError'
  | 'IdlenessLimitExceeded'
  | 'SecurityViolation'

export type QuestionSummary = { id: number; title: string }

export type TriedQuestion = QuestionSummary & { lastVerdict: Verdict | null }

export type UserProfile = {
  id: number
  username: string
  creationDate: string
  teamId: number | null
  isBannedFromVideos: boolean
  metrics: Metric
  solved: QuestionSummary[]
  tried: TriedQuestion[]
}
