import { mockFetch } from '@/test/fetchMock'
import { ApiError } from './http'
import {
  createTeam,
  disbandTeam,
  getTeam,
  getTeamMetrics,
  joinTeam,
  leaveTeam,
  listTeams,
  renameTeam,
  teamMaxMembers,
  transferTeamManager,
} from './teams'
import type { Metric, Team } from './types'

const team: Team = {
  id: 4,
  name: 'Bit Bandits',
  creationDate: '2026-03-02T12:00:00Z',
  creatorId: 7,
  managerId: 7,
  members: [{ id: 7, username: 'ada' }],
}

const metrics: Metric = {
  attempts: 10,
  accepted: 4,
  wrongAnswer: 3,
  timeLimit: 1,
  memoryLimit: 0,
  runtimeError: 1,
  compilationError: 1,
  idlenessLimitExceeded: 0,
  securityViolation: 0,
}

function sentJson(call: Parameters<typeof fetch>): unknown {
  const body = call[1]?.body
  return typeof body === 'string' ? JSON.parse(body) : undefined
}

test('teams hold at most three members', () => {
  expect(teamMaxMembers).toBe(3)
})

test('listTeams and getTeam read teams', async () => {
  mockFetch({ 'GET /api/teams': { status: 200, body: [team] }, 'GET /api/teams/4': { status: 200, body: team } })

  await expect(listTeams()).resolves.toEqual([team])
  await expect(getTeam(4)).resolves.toEqual(team)
})

test('getTeamMetrics reads the team metrics', async () => {
  mockFetch({ 'GET /api/teams/4/metrics': { status: 200, body: metrics } })

  await expect(getTeamMetrics(4)).resolves.toEqual(metrics)
})

test('createTeam posts the name and returns the created team', async () => {
  const { calls } = mockFetch({ 'POST /api/teams': { status: 201, body: team } })

  await expect(createTeam('Bit Bandits')).resolves.toEqual(team)
  expect(sentJson(calls('POST /api/teams')[0])).toEqual({ name: 'Bit Bandits' })
})

test('renameTeam puts the new name', async () => {
  const renamed = { ...team, name: 'Byte Club' }
  const { calls } = mockFetch({ 'PUT /api/teams/4': { status: 200, body: renamed } })

  await expect(renameTeam(4, 'Byte Club')).resolves.toEqual(renamed)
  expect(sentJson(calls('PUT /api/teams/4')[0])).toEqual({ name: 'Byte Club' })
})

test('transferTeamManager puts the new manager id', async () => {
  const transferred = { ...team, managerId: 9 }
  const { calls } = mockFetch({ 'PUT /api/teams/4/manager': { status: 200, body: transferred } })

  await expect(transferTeamManager(4, 9)).resolves.toEqual(transferred)
  expect(sentJson(calls('PUT /api/teams/4/manager')[0])).toEqual({ userId: 9 })
})

test('joinTeam posts to the members and returns the team', async () => {
  const { calls } = mockFetch({ 'POST /api/teams/4/members': { status: 200, body: team } })

  await expect(joinTeam(4)).resolves.toEqual(team)
  expect(calls('POST /api/teams/4/members')[0][1]?.body).toBeUndefined()
})

test('disbandTeam and leaveTeam resolve on 204', async () => {
  const { calls } = mockFetch({
    'DELETE /api/teams/4': { status: 204 },
    'DELETE /api/teams/4/members/me': { status: 204 },
  })

  await expect(disbandTeam(4)).resolves.toBeUndefined()
  await expect(leaveTeam(4)).resolves.toBeUndefined()
  expect(calls('DELETE /api/teams/4')).toHaveLength(1)
  expect(calls('DELETE /api/teams/4/members/me')).toHaveLength(1)
})

test('a 409 problem surfaces its detail', async () => {
  mockFetch({
    'POST /api/teams/4/members': { status: 409, body: { title: 'Conflict', detail: 'Team is full.', status: 409 } },
  })

  const error = await joinTeam(4).catch((caught: unknown) => caught)

  expect(error).toBeInstanceOf(ApiError)
  expect(error).toMatchObject({ status: 409, detail: 'Team is full.' })
})
