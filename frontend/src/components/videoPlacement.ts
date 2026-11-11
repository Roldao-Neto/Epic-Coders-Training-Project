import type { RoadmapVideo, Video } from '@/api/types'

export type PlacementSlot = number | 'end'

export type VideoPlacement = { videoId: number; position: number }

type PlacedVideo = Pick<RoadmapVideo, 'id' | 'position' | 'status'>

const byPositionThenId = (left: PlacedVideo, right: PlacedVideo) => left.position - right.position || left.id - right.id

export function siblingVideos(videoId: number, roadmapVideos: PlacedVideo[]): PlacedVideo[] {
  return roadmapVideos.filter((other) => other.id !== videoId && other.status === 'Approved').sort(byPositionThenId)
}

export function placementsFor(
  video: Pick<Video, 'id' | 'roadmapId' | 'position'>,
  roadmapId: number,
  roadmapVideos: PlacedVideo[],
  slot: PlacementSlot,
): VideoPlacement[] {
  const siblings = siblingVideos(video.id, roadmapVideos)
  const index = slot === 'end' ? siblings.length : Math.min(slot, siblings.length)
  const order = [...siblings.slice(0, index), video, ...siblings.slice(index)]
  return order.flatMap((item, position) => {
    const isPlacedVideo = item.id === video.id
    const moved = isPlacedVideo
      ? video.roadmapId !== roadmapId || video.position !== position
      : item.position !== position
    return moved ? [{ videoId: item.id, position }] : []
  })
}
