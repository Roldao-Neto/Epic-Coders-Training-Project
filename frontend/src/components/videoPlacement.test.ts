import { placementsFor, siblingVideos } from '@/components/videoPlacement'

const approved = (id: number, position: number) => ({ id, position, status: 'Approved' as const })

const roadmapVideos = [approved(3, 1), approved(1, 0), approved(9, 2)]

test('siblings exclude the placed video and follow position then id', () => {
  expect(siblingVideos(9, [...roadmapVideos, approved(4, 1)]).map((video) => video.id)).toEqual([1, 3, 4])
})

test('a video already at the end of its roadmap needs no placement', () => {
  expect(placementsFor({ id: 9, roadmapId: 5, position: 2 }, 5, roadmapVideos, 'end')).toEqual([])
})

test('moving to another roadmap appends after its videos', () => {
  expect(placementsFor({ id: 20, roadmapId: 5, position: 0 }, 6, roadmapVideos, 'end')).toEqual([
    { videoId: 20, position: 3 },
  ])
})

test('an explicit slot inserts the video and shifts the videos after it', () => {
  expect(placementsFor({ id: 9, roadmapId: 5, position: 2 }, 5, roadmapVideos, 1)).toEqual([
    { videoId: 9, position: 1 },
    { videoId: 3, position: 2 },
  ])
})

test('pending and rejected videos are neither slots nor shifted', () => {
  const mixed = [
    approved(1, 0),
    { id: 2, position: 1, status: 'Pending' as const },
    { id: 3, position: 2, status: 'Rejected' as const },
    approved(4, 3),
  ]
  expect(siblingVideos(20, mixed).map((video) => video.id)).toEqual([1, 4])
  expect(placementsFor({ id: 20, roadmapId: null, position: 0 }, 6, mixed, 0)).toEqual([
    { videoId: 20, position: 0 },
    { videoId: 1, position: 1 },
    { videoId: 4, position: 2 },
  ])
})
