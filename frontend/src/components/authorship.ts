import type { Me } from '@/api/types'

export function parseRouteId(raw: string | undefined): number | null {
  const id = Number(raw)
  return Number.isInteger(id) && id > 0 ? id : null
}

export const canModifyAuthored = (viewer: Me, item: { authorId: number | null }) =>
  viewer.role === 'admin' || item.authorId === viewer.id
