import { gap } from '@/components/gap'
import { Icon } from '@/components/Icon'
import { ptBR } from '@/i18n/pt-BR'

type ReactionsProps = {
  likes: number
  dislikes: number
  liked?: boolean
  disliked?: boolean
  readOnly?: boolean
  pending?: boolean
  onLike?: () => void
  onDislike?: () => void
}

export function Reactions({
  likes,
  dislikes,
  liked = false,
  disliked = false,
  readOnly = false,
  pending = false,
  onLike,
  onDislike,
}: ReactionsProps) {
  if (readOnly) {
    return (
      <div className="ec-row" style={gap(12)} role="group" aria-label={ptBR.reactions.label}>
        <span className="ec-row ec-mono ec-muted" style={gap(4)}>
          <Icon name="thumbsUp" size="sm" />
          {likes}
          <span className="ec-sr">{ptBR.reactions.likesSuffix}</span>
        </span>
        <span className="ec-row ec-mono ec-muted" style={gap(4)}>
          <Icon name="thumbsDown" size="sm" />
          {dislikes}
          <span className="ec-sr">{ptBR.reactions.dislikesSuffix}</span>
        </span>
      </div>
    )
  }

  return (
    <div className="ec-react" role="group" aria-label={ptBR.reactions.label}>
      <button type="button" aria-pressed={liked} aria-label={ptBR.reactions.like(likes)} disabled={pending} onClick={onLike}>
        <Icon name="thumbsUp" />
        {likes}
      </button>
      <button
        type="button"
        aria-pressed={disliked}
        aria-label={ptBR.reactions.dislike(dislikes)}
        disabled={pending}
        onClick={onDislike}
      >
        <Icon name="thumbsDown" />
        {dislikes}
      </button>
    </div>
  )
}
