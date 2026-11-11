import { mockFetch, sentJson } from '@/test/fetchMock'
import { ApiError } from './http'
import { createRoadmap, deleteRoadmap, getRoadmap, listRoadmaps, updateRoadmap } from './roadmaps'
import type { Roadmap, RoadmapInput } from './types'

const roadmap: Roadmap = {
  id: 3,
  title: 'Grafos',
  isOpenAccess: true,
  position: 0,
  parentId: null,
  children: [{ id: 5, title: 'Caminhos mínimos', isOpenAccess: false, position: 0 }],
  videos: [
    {
      id: 8,
      title: 'BFS',
      url: 'https://www.youtube.com/watch?v=abc',
      durationSeconds: 680,
      position: 0,
      status: 'Approved',
      authorId: 7,
      authorUsername: 'ada',
      rejectionReason: null,
    },
  ],
}

const input: RoadmapInput = { title: 'Grafos', isOpenAccess: true, parentId: null, position: 0 }

test('listRoadmaps and getRoadmap read roadmaps', async () => {
  mockFetch({
    'GET /api/roadmaps': { status: 200, body: [roadmap] },
    'GET /api/roadmaps/3': { status: 200, body: roadmap },
  })

  await expect(listRoadmaps()).resolves.toEqual([roadmap])
  await expect(getRoadmap(3)).resolves.toEqual(roadmap)
})

test('createRoadmap posts every field and returns the 201 body', async () => {
  const { calls } = mockFetch({ 'POST /api/roadmaps': { status: 201, body: roadmap } })

  await expect(createRoadmap(input)).resolves.toEqual(roadmap)
  expect(sentJson(calls('POST /api/roadmaps')[0])).toEqual(input)
})

test('updateRoadmap puts every field', async () => {
  const moved = { ...input, parentId: 2, position: 4 }
  const { calls } = mockFetch({ 'PUT /api/roadmaps/3': { status: 200, body: { ...roadmap, parentId: 2, position: 4 } } })

  await expect(updateRoadmap(3, moved)).resolves.toMatchObject({ parentId: 2, position: 4 })
  expect(sentJson(calls('PUT /api/roadmaps/3')[0])).toEqual(moved)
})

test('deleteRoadmap resolves on 204', async () => {
  const { calls } = mockFetch({ 'DELETE /api/roadmaps/3': { status: 204 } })

  await expect(deleteRoadmap(3)).resolves.toBeUndefined()
  expect(calls('DELETE /api/roadmaps/3')).toHaveLength(1)
})

test('a 404 problem surfaces as ApiError', async () => {
  mockFetch({ 'GET /api/roadmaps/9': { status: 404, body: { title: 'Not Found', detail: 'Roadmap not found.', status: 404 } } })

  const error = await getRoadmap(9).catch((caught: unknown) => caught)

  expect(error).toBeInstanceOf(ApiError)
  expect(error).toMatchObject({ status: 404, detail: 'Roadmap not found.' })
})

test('a 409 problem on delete surfaces its detail', async () => {
  mockFetch({
    'DELETE /api/roadmaps/3': {
      status: 409,
      body: { title: 'Conflict', detail: 'Roadmap still has child roadmaps or videos.', status: 409 },
    },
  })

  await expect(deleteRoadmap(3)).rejects.toMatchObject({
    status: 409,
    detail: 'Roadmap still has child roadmaps or videos.',
  })
})
