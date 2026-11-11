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

export type VideoStatus = 'Pending' | 'Approved' | 'Rejected'

export type RoadmapSummary = { id: number; title: string; isOpenAccess: boolean; position: number }

export type RoadmapVideo = {
  id: number
  title: string
  url: string
  durationSeconds: number
  position: number
  status: VideoStatus
  authorId: number | null
  authorUsername: string | null
  rejectionReason: string | null
}

export type Roadmap = RoadmapSummary & {
  parentId: number | null
  children: RoadmapSummary[]
  videos: RoadmapVideo[]
}

export type RoadmapInput = { title: string; isOpenAccess: boolean; parentId: number | null; position: number }

export type Video = {
  id: number
  url: string
  title: string
  durationSeconds: number
  likes: number
  dislikes: number
  authorId: number | null
  authorUsername: string | null
  roadmapId: number | null
  position: number
  status: VideoStatus
  rejectionReason: string | null
}

export type VideoInput = { url: string; title: string; durationSeconds: number }

export type VideoCreateInput = VideoInput & { roadmapId: number }

export type Reaction = { likes: number; dislikes: number; liked: boolean; disliked: boolean }

export type Question = {
  id: number
  title: string
  isExternal: boolean
  questionPath: string
  solutionPath: string | null
  authorId: number | null
  authorUsername: string | null
  videoSolutionId: number | null
  likes: number
  dislikes: number
}

export type QuestionInput = { title: string; isExternal: boolean; questionPath: string; solutionPath: string | null }

export type AttemptResult = { solved: boolean; tried: boolean }

export type Comment = {
  id: number
  authorId: number
  authorUsername: string
  text: string
  date: string
  isDeleted: boolean
  replies: Comment[]
}

export type VideoBannedUser = { id: number; username: string; bannedWhen: string }
