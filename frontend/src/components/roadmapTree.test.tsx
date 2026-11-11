import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import type { Roadmap, RoadmapSummary } from '@/api/types'
import { mockFetch } from '@/test/fetchMock'
import { createTestQueryClient } from '@/test/renderWithProviders'
import { useRoadmapAncestors, useRoadmapOptions } from './roadmapTree'

const summary = (id: number, title: string, position: number): RoadmapSummary => ({
  id,
  title,
  isOpenAccess: true,
  position,
})

const roadmap = (node: RoadmapSummary, parentId: number | null, children: RoadmapSummary[] = []): Roadmap => ({
  ...node,
  parentId,
  children,
  videos: [],
})

const graphs = summary(1, 'Grafos', 0)
const basics = summary(2, 'Fundamentos', 1)
const shortestPaths = summary(3, 'Caminhos mínimos', 1)
const traversal = summary(4, 'Busca', 0)
const dijkstra = summary(5, 'Dijkstra', 0)

const graphsRoadmap = roadmap(graphs, null, [shortestPaths, traversal])
const shortestPathsRoadmap = roadmap(shortestPaths, 1, [dijkstra])
const traversalRoadmap = roadmap(traversal, 1)
const dijkstraRoadmap = roadmap(dijkstra, 3)
const basicsRoadmap = roadmap(basics, null)

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={createTestQueryClient()}>{children}</QueryClientProvider>
}

test('useRoadmapAncestors is empty for a root roadmap and fetches nothing', () => {
  const { fetchMock } = mockFetch({})

  const { result } = renderHook(() => useRoadmapAncestors(graphsRoadmap), { wrapper })

  expect(result.current).toEqual({ ancestors: [], isPending: false })
  expect(fetchMock).not.toHaveBeenCalled()
})

test('useRoadmapAncestors follows two levels root-first, one request per level', async () => {
  const { calls } = mockFetch({
    'GET /api/roadmaps/3': { status: 200, body: shortestPathsRoadmap },
    'GET /api/roadmaps/1': { status: 200, body: graphsRoadmap },
  })

  const { result } = renderHook(() => useRoadmapAncestors(dijkstraRoadmap), { wrapper })

  expect(result.current.isPending).toBe(true)
  await waitFor(() => expect(result.current.isPending).toBe(false))
  expect(result.current.ancestors).toEqual([
    { id: 1, title: 'Grafos' },
    { id: 3, title: 'Caminhos mínimos' },
  ])
  expect(calls('GET /api/roadmaps/3')).toHaveLength(1)
  expect(calls('GET /api/roadmaps/1')).toHaveLength(1)
})

test('useRoadmapAncestors is empty while the roadmap is unknown', () => {
  mockFetch({})

  const { result } = renderHook(() => useRoadmapAncestors(undefined), { wrapper })

  expect(result.current).toEqual({ ancestors: [], isPending: false })
})

test('useRoadmapOptions lists a two-level tree in position order with path labels', async () => {
  mockFetch({
    'GET /api/roadmaps': { status: 200, body: [basicsRoadmap, roadmap(graphs, null, [traversal])] },
    'GET /api/roadmaps/4': { status: 200, body: traversalRoadmap },
  })

  const { result } = renderHook(() => useRoadmapOptions(), { wrapper })

  await waitFor(() => expect(result.current.isPending).toBe(false))
  expect(result.current.options).toEqual([
    { id: 1, label: 'Grafos', depth: 0 },
    { id: 4, label: 'Grafos › Busca', depth: 1 },
    { id: 2, label: 'Fundamentos', depth: 0 },
  ])
})

test('useRoadmapOptions follows a three-level tree as levels arrive', async () => {
  const { calls } = mockFetch({
    'GET /api/roadmaps': { status: 200, body: [basicsRoadmap, graphsRoadmap] },
    'GET /api/roadmaps/3': { status: 200, body: shortestPathsRoadmap },
    'GET /api/roadmaps/4': { status: 200, body: traversalRoadmap },
    'GET /api/roadmaps/5': { status: 200, body: dijkstraRoadmap },
  })

  const { result } = renderHook(() => useRoadmapOptions(), { wrapper })

  await waitFor(() => expect(result.current.options).toHaveLength(5))
  await waitFor(() => expect(result.current.isPending).toBe(false))
  expect(result.current.options).toEqual([
    { id: 1, label: 'Grafos', depth: 0 },
    { id: 4, label: 'Grafos › Busca', depth: 1 },
    { id: 3, label: 'Grafos › Caminhos mínimos', depth: 1 },
    { id: 5, label: 'Grafos › Caminhos mínimos › Dijkstra', depth: 2 },
    { id: 2, label: 'Fundamentos', depth: 0 },
  ])
  expect(calls('GET /api/roadmaps/1')).toHaveLength(0)
  expect(calls('GET /api/roadmaps/5')).toHaveLength(1)
})
