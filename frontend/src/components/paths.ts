import type { Me } from '@/api/types'

export const roadmapsPath = '/trilhas'
export const roadmapPath = (id: number) => `/trilhas/${id}`
export const videoUploadPath = (roadmapId: number | null) =>
  roadmapId === null ? '/trilhas/enviar' : `/trilhas/enviar?trilha=${roadmapId}`
export const videoPath = (id: number) => `/videos/${id}`
export const videoEditPath = (id: number) => `/videos/${id}/editar`
export const questionsPath = '/questoes'
export const newQuestionPath = '/questoes/nova'
export const questionPath = (id: number) => `/questoes/${id}`
export const questionEditPath = (id: number) => `/questoes/${id}/editar`
export const teamsPath = '/times'
export const teamPath = (id: number) => `/times/${id}`
export const myProfilePath = '/perfil'
export const profilePath = (id: number) => `/perfil/${id}`
export const profilePathFor = (session: Me, userId: number) =>
  userId === session.id ? myProfilePath : profilePath(userId)
