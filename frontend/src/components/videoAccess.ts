import { getVideo } from '@/api/videos'
import { queryKeys } from '@/api/queryKeys'
import type { Reaction, Video } from '@/api/types'
import { retryUnlessNotFound } from './retryUnlessNotFound'

export type VideoWithReaction = Video & Partial<Pick<Reaction, 'liked' | 'disliked'>>

export const videoQuery = (id: number) => ({
  queryKey: queryKeys.video(id),
  queryFn: (): Promise<VideoWithReaction> => getVideo(id),
  retry: retryUnlessNotFound,
})
