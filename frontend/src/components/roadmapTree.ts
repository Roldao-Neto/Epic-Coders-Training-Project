import { useQueries, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/api/queryKeys'
import { getRoadmap, listRoadmaps } from '@/api/roadmaps'
import type { Roadmap, RoadmapSummary } from '@/api/types'
import { retryUnlessNotFound } from './retryUnlessNotFound'

export type RoadmapAncestor = { id: number; title: string }
export type RoadmapOption = { id: number; label: string; depth: number }

const roadmapLabelSeparator = ' › '

export const roadmapQuery = (id: number) => ({
  queryKey: queryKeys.roadmap(id),
  queryFn: () => getRoadmap(id),
  retry: retryUnlessNotFound,
})

const cachedRoadmap = (queryClient: QueryClient, id: number) =>
  queryClient.getQueryData<Roadmap>(queryKeys.roadmap(id))

const byPosition = (left: RoadmapSummary, right: RoadmapSummary) => left.position - right.position

function ancestorIdsInCache(queryClient: QueryClient, roadmap: Roadmap | undefined): number[] {
  const ancestorIds: number[] = []
  let parentId = roadmap?.parentId ?? null
  while (parentId !== null && parentId !== roadmap?.id && !ancestorIds.includes(parentId)) {
    ancestorIds.push(parentId)
    parentId = cachedRoadmap(queryClient, parentId)?.parentId ?? null
  }
  return ancestorIds
}

export function useRoadmapAncestors(roadmap: Roadmap | undefined) {
  const queryClient = useQueryClient()
  const ancestorIds = ancestorIdsInCache(queryClient, roadmap)
  const ancestorQueries = useQueries({ queries: ancestorIds.map(roadmapQuery) })
  const resolvedNearestFirst: RoadmapAncestor[] = []
  for (const { data } of ancestorQueries) {
    if (!data) break
    resolvedNearestFirst.push({ id: data.id, title: data.title })
  }
  return {
    ancestors: resolvedNearestFirst.reverse(),
    isPending: ancestorQueries.some((query) => query.isPending),
  }
}

export function useRoadmapTrail(roadmapId: number | null) {
  const roadmapDetail = useQuery({ ...roadmapQuery(roadmapId ?? 0), enabled: roadmapId !== null })
  const roadmap = roadmapDetail.data
  const { ancestors } = useRoadmapAncestors(roadmap)
  const trail: RoadmapAncestor[] = roadmap ? [...ancestors, { id: roadmap.id, title: roadmap.title }] : []
  return { roadmap, trail }
}

type RoadmapLookup = (id: number) => Roadmap | undefined

function subtreeIds(findRoadmap: RoadmapLookup, nodes: RoadmapSummary[]): number[] {
  return nodes.flatMap((node) => [node.id, ...subtreeIds(findRoadmap, findRoadmap(node.id)?.children ?? [])])
}

function optionsInTreeOrder(
  findRoadmap: RoadmapLookup,
  nodes: RoadmapSummary[],
  parentLabel: string | null,
  depth: number,
): RoadmapOption[] {
  return [...nodes].sort(byPosition).flatMap((node) => {
    const label = parentLabel === null ? node.title : `${parentLabel}${roadmapLabelSeparator}${node.title}`
    const children = findRoadmap(node.id)?.children ?? []
    return [{ id: node.id, label, depth }, ...optionsInTreeOrder(findRoadmap, children, label, depth + 1)]
  })
}

export function useRoadmapOptions() {
  const queryClient = useQueryClient()
  const rootsQuery = useQuery({ queryKey: queryKeys.roadmaps, queryFn: listRoadmaps })
  const roots = rootsQuery.data ?? []
  const rootsById = new Map(roots.map((root) => [root.id, root]))
  const findInCache: RoadmapLookup = (id) => rootsById.get(id) ?? cachedRoadmap(queryClient, id)
  const descendantIds = subtreeIds(
    findInCache,
    roots.flatMap((root) => root.children),
  )
  const descendantQueries = useQueries({ queries: descendantIds.map(roadmapQuery) })
  const loadedById = new Map(rootsById)
  for (const { data } of descendantQueries) if (data) loadedById.set(data.id, data)
  return {
    options: optionsInTreeOrder((id) => loadedById.get(id), roots, null, 0),
    isPending: rootsQuery.isPending || descendantQueries.some((query) => query.isPending),
  }
}
