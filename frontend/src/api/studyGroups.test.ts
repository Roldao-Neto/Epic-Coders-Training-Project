import { mockFetch } from '@/test/fetchMock'
import { ApiError } from './http'
import {
  createStudyGroup,
  disbandStudyGroup,
  getStudyGroup,
  joinStudyGroup,
  leaveStudyGroup,
  listStudyGroups,
  renameStudyGroup,
  transferStudyGroupManager,
} from './studyGroups'
import type { StudyGroup } from './types'

const group: StudyGroup = {
  id: 2,
  name: 'Grafos',
  creatorId: 7,
  managerId: 7,
  members: [{ id: 7, username: 'ada' }],
}

function sentJson(call: Parameters<typeof fetch>): unknown {
  const body = call[1]?.body
  return typeof body === 'string' ? JSON.parse(body) : undefined
}

test('listStudyGroups and getStudyGroup read groups', async () => {
  mockFetch({
    'GET /api/study-groups': { status: 200, body: [group] },
    'GET /api/study-groups/2': { status: 200, body: group },
  })

  await expect(listStudyGroups()).resolves.toEqual([group])
  await expect(getStudyGroup(2)).resolves.toEqual(group)
})

test('createStudyGroup posts the name and returns the created group', async () => {
  const { calls } = mockFetch({ 'POST /api/study-groups': { status: 201, body: group } })

  await expect(createStudyGroup('Grafos')).resolves.toEqual(group)
  expect(sentJson(calls('POST /api/study-groups')[0])).toEqual({ name: 'Grafos' })
})

test('renameStudyGroup puts the new name', async () => {
  const renamed = { ...group, name: 'DP' }
  const { calls } = mockFetch({ 'PUT /api/study-groups/2': { status: 200, body: renamed } })

  await expect(renameStudyGroup(2, 'DP')).resolves.toEqual(renamed)
  expect(sentJson(calls('PUT /api/study-groups/2')[0])).toEqual({ name: 'DP' })
})

test('transferStudyGroupManager puts the new manager id', async () => {
  const transferred = { ...group, managerId: 9 }
  const { calls } = mockFetch({ 'PUT /api/study-groups/2/manager': { status: 200, body: transferred } })

  await expect(transferStudyGroupManager(2, 9)).resolves.toEqual(transferred)
  expect(sentJson(calls('PUT /api/study-groups/2/manager')[0])).toEqual({ userId: 9 })
})

test('joinStudyGroup posts to the members and returns the group', async () => {
  mockFetch({ 'POST /api/study-groups/2/members': { status: 200, body: group } })

  await expect(joinStudyGroup(2)).resolves.toEqual(group)
})

test('disbandStudyGroup and leaveStudyGroup resolve on 204', async () => {
  const { calls } = mockFetch({
    'DELETE /api/study-groups/2': { status: 204 },
    'DELETE /api/study-groups/2/members/me': { status: 204 },
  })

  await expect(disbandStudyGroup(2)).resolves.toBeUndefined()
  await expect(leaveStudyGroup(2)).resolves.toBeUndefined()
  expect(calls('DELETE /api/study-groups/2')).toHaveLength(1)
  expect(calls('DELETE /api/study-groups/2/members/me')).toHaveLength(1)
})

test('a 409 problem surfaces its detail', async () => {
  mockFetch({
    'DELETE /api/study-groups/2/members/me': {
      status: 409,
      body: { title: 'Conflict', detail: 'The manager cannot leave.', status: 409 },
    },
  })

  const error = await leaveStudyGroup(2).catch((caught: unknown) => caught)

  expect(error).toBeInstanceOf(ApiError)
  expect(error).toMatchObject({ status: 409, detail: 'The manager cannot leave.' })
})
