import { apiFetch } from './http'
import type { Metric, Team } from './types'

export const teamMaxMembers = 3

const teamsPath = '/api/teams'
const teamPath = (id: number) => `${teamsPath}/${id}`

export function listTeams(): Promise<Team[]> {
  return apiFetch<Team[]>(teamsPath)
}

export function getTeam(id: number): Promise<Team> {
  return apiFetch<Team>(teamPath(id))
}

export function getTeamMetrics(id: number): Promise<Metric> {
  return apiFetch<Metric>(`${teamPath(id)}/metrics`)
}

export function createTeam(name: string): Promise<Team> {
  return apiFetch<Team>(teamsPath, { method: 'POST', json: { name } })
}

export function renameTeam(id: number, name: string): Promise<Team> {
  return apiFetch<Team>(teamPath(id), { method: 'PUT', json: { name } })
}

export function disbandTeam(id: number): Promise<void> {
  return apiFetch<void>(teamPath(id), { method: 'DELETE' })
}

export function transferTeamManager(id: number, userId: number): Promise<Team> {
  return apiFetch<Team>(`${teamPath(id)}/manager`, { method: 'PUT', json: { userId } })
}

export function joinTeam(id: number): Promise<Team> {
  return apiFetch<Team>(`${teamPath(id)}/members`, { method: 'POST' })
}

export function leaveTeam(id: number): Promise<void> {
  return apiFetch<void>(`${teamPath(id)}/members/me`, { method: 'DELETE' })
}
