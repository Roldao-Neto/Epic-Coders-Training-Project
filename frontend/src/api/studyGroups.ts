import { apiFetch } from './http'
import type { StudyGroup } from './types'

const studyGroupsPath = '/api/study-groups'
const studyGroupPath = (id: number) => `${studyGroupsPath}/${id}`

export function listStudyGroups(): Promise<StudyGroup[]> {
  return apiFetch<StudyGroup[]>(studyGroupsPath)
}

export function getStudyGroup(id: number): Promise<StudyGroup> {
  return apiFetch<StudyGroup>(studyGroupPath(id))
}

export function createStudyGroup(name: string): Promise<StudyGroup> {
  return apiFetch<StudyGroup>(studyGroupsPath, { method: 'POST', json: { name } })
}

export function renameStudyGroup(id: number, name: string): Promise<StudyGroup> {
  return apiFetch<StudyGroup>(studyGroupPath(id), { method: 'PUT', json: { name } })
}

export function disbandStudyGroup(id: number): Promise<void> {
  return apiFetch<void>(studyGroupPath(id), { method: 'DELETE' })
}

export function transferStudyGroupManager(id: number, userId: number): Promise<StudyGroup> {
  return apiFetch<StudyGroup>(`${studyGroupPath(id)}/manager`, { method: 'PUT', json: { userId } })
}

export function joinStudyGroup(id: number): Promise<StudyGroup> {
  return apiFetch<StudyGroup>(`${studyGroupPath(id)}/members`, { method: 'POST' })
}

export function leaveStudyGroup(id: number): Promise<void> {
  return apiFetch<void>(`${studyGroupPath(id)}/members/me`, { method: 'DELETE' })
}
