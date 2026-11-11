import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query'
import type { Reaction } from '@/api/types'
import { Reactions } from '@/components/Reactions'
import { useToast } from '@/components/useToast'
import { ptBR } from '@/i18n/pt-BR'

export type ReactionChoice = 'like' | 'dislike'

type Reactable = Pick<Reaction, 'likes' | 'dislikes'> & Partial<Pick<Reaction, 'liked' | 'disliked'>>

type ReactionControlProps = {
  item: Reactable
  cacheKey: QueryKey
  react: (choice: ReactionChoice) => Promise<Reaction>
  readOnly: boolean
}

export function ReactionControl({ item, cacheKey, react, readOnly }: ReactionControlProps) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const reactMutation = useMutation({
    mutationFn: react,
    onSuccess: (reaction) =>
      queryClient.setQueryData<Reactable>(cacheKey, (cached) => (cached ? { ...cached, ...reaction } : cached)),
    onError: (error) => toast.error(ptBR.toasts.reactionFailed, error),
  })
  return (
    <Reactions
      likes={item.likes}
      dislikes={item.dislikes}
      liked={item.liked}
      disliked={item.disliked}
      readOnly={readOnly}
      pending={reactMutation.isPending}
      onLike={() => reactMutation.mutate('like')}
      onDislike={() => reactMutation.mutate('dislike')}
    />
  )
}
