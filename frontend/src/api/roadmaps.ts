import { apiFetch } from './http'
import type { Roadmap, RoadmapInput } from './types'

const roadmapsPath = '/api/roadmaps'
const roadmapPath = (id: number) => `${roadmapsPath}/${id}`

export function listRoadmaps(): Promise<Roadmap[]> {
  return apiFetch<Roadmap[]>(roadmapsPath)
}

export function getRoadmap(id: number): Promise<Roadmap> {
  return apiFetch<Roadmap>(roadmapPath(id))
}

export function createRoadmap(input: RoadmapInput): Promise<Roadmap> {
  return apiFetch<Roadmap>(roadmapsPath, { method: 'POST', json: input })
}

export function updateRoadmap(id: number, input: RoadmapInput): Promise<Roadmap> {
  return apiFetch<Roadmap>(roadmapPath(id), { method: 'PUT', json: input })
}

export function deleteRoadmap(id: number): Promise<void> {
  return apiFetch<void>(roadmapPath(id), { method: 'DELETE' })
}
