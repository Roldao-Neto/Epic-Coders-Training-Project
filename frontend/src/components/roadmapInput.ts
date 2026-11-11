import type { Roadmap, RoadmapInput } from '@/api/types'

export const nextPosition = (siblings: { position: number }[]) =>
  siblings.reduce((highest, sibling) => Math.max(highest, sibling.position + 1), 0)

export function newRoadmapInput(parentId: number | null, position: number): RoadmapInput {
  return { title: '', isOpenAccess: false, parentId, position }
}

export function roadmapInputOf({ title, isOpenAccess, parentId, position }: Roadmap): RoadmapInput {
  return { title, isOpenAccess, parentId, position }
}
