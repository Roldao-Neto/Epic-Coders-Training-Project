import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { createComment, deleteComment, listComments, replyToComment } from '@/api/comments'
import { queryKeys } from '@/api/queryKeys'
import type { Comment, Me } from '@/api/types'
import { ApiErrorState } from '@/components/ApiErrorState'
import { countVisibleComments } from '@/components/commentTree'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { describedBy } from '@/components/describedBy'
import { FieldError } from '@/components/FieldError'
import { formatRelative } from '@/components/format'
import { gap } from '@/components/gap'
import { Icon } from '@/components/Icon'
import { initialsOf } from '@/components/userName'
import { useToast } from '@/components/useToast'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.comments

export const commentTextMaxLength = 2000

const commentSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, labels.validation.required)
    .max(commentTextMaxLength, labels.validation.tooLong(commentTextMaxLength)),
})

type CommentThreadProps = { videoId: number; viewer: Me }

export function CommentThread({ videoId, viewer }: CommentThreadProps) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [replyingToId, setReplyingToId] = useState<number | null>(null)
  const [removing, setRemoving] = useState<Comment | null>(null)
  const headingId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const focusAfterRemoveDialog = useRef<HTMLElement | null>(null)
  const commentsQuery = useQuery({ queryKey: queryKeys.comments(videoId), queryFn: () => listComments(videoId) })

  const refreshComments = () => queryClient.invalidateQueries({ queryKey: queryKeys.comments(videoId), exact: true })

  const createMutation = useMutation({
    mutationFn: (text: string) => createComment(videoId, text),
    onSuccess: async () => {
      toast.success(ptBR.toasts.commentPublished)
      await refreshComments()
    },
    onError: (error) => toast.error(ptBR.toasts.commentFailed, error),
  })

  const replyMutation = useMutation({
    mutationFn: ({ parentId, text }: { parentId: number; text: string }) => replyToComment(parentId, text),
    onSuccess: async () => {
      setReplyingToId(null)
      toast.success(ptBR.toasts.replyPublished)
      await refreshComments()
    },
    onError: (error) => toast.error(ptBR.toasts.commentFailed, error),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteComment(id),
    onSuccess: async () => {
      focusAfterRemoveDialog.current = heading.current
      setRemoving(null)
      toast.success(ptBR.toasts.commentRemoved)
      await refreshComments()
    },
  })

  function openRemoveDialog(comment: Comment) {
    deleteMutation.reset()
    focusAfterRemoveDialog.current = null
    setRemoving(comment)
  }

  const comments = commentsQuery.data
  const canRemove = (comment: Comment) => viewer.role === 'admin' || comment.authorId === viewer.id

  return (
    <section className="ec-section" aria-labelledby={headingId}>
      <div className="ec-row ec-between">
        <h2 className="ec-h2" id={headingId} ref={heading} tabIndex={-1}>
          {labels.title} {comments && <span className="ec-mono ec-subtle">{countVisibleComments(comments)}</span>}
        </h2>
      </div>
      <div className="ec-stack" style={gap(20)}>
        <CommentForm
          label={labels.newLabel}
          placeholder={labels.placeholder}
          submitLabel={labels.publish}
          pending={createMutation.isPending}
          onPublish={(text) => createMutation.mutateAsync(text)}
        />
        <hr className="ec-hr" />
        {commentsQuery.isPending ? (
          <span className="ec-skel ec-skel--block" aria-busy="true" aria-label={labels.loading} />
        ) : commentsQuery.isError ? (
          <ApiErrorState error={commentsQuery.error} onRetry={() => void commentsQuery.refetch()} />
        ) : commentsQuery.data.length === 0 ? (
          <p className="ec-subtle">{labels.empty}</p>
        ) : (
          commentsQuery.data.map((comment) => (
            <CommentNode
              key={comment.id}
              comment={comment}
              replyingToId={replyingToId}
              onReply={setReplyingToId}
              canRemove={canRemove}
              onRemove={openRemoveDialog}
              replyPending={replyMutation.isPending}
              onPublishReply={(parentId, text) => replyMutation.mutateAsync({ parentId, text })}
            />
          ))
        )}
      </div>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={ptBR.dialogs.removeComment.title}
        consequence={ptBR.dialogs.removeComment.text}
        confirmLabel={ptBR.dialogs.removeComment.confirm}
        onConfirm={() => removing && deleteMutation.mutate(removing.id)}
        pending={deleteMutation.isPending}
        error={deleteMutation.error}
        returnFocus={focusAfterRemoveDialog}
      />
    </section>
  )
}

type CommentNodeProps = {
  comment: Comment
  replyingToId: number | null
  onReply: (id: number | null) => void
  canRemove: (comment: Comment) => boolean
  onRemove: (comment: Comment) => void
  replyPending: boolean
  onPublishReply: (parentId: number, text: string) => Promise<unknown>
}

function CommentNode(props: CommentNodeProps) {
  const { comment, replyingToId, onReply, canRemove, onRemove, replyPending, onPublishReply } = props
  const replyButton = useRef<HTMLButtonElement>(null)
  const isReplying = replyingToId === comment.id

  function cancelReply() {
    onReply(null)
    replyButton.current?.focus()
  }

  async function publishReply(text: string) {
    await onPublishReply(comment.id, text)
    replyButton.current?.focus()
  }

  return (
    <article className={comment.isDeleted ? 'ec-comment ec-comment--removed' : 'ec-comment'}>
      <span className="ec-avatar" aria-hidden="true">
        {comment.isDeleted ? labels.removedAvatar : initialsOf(comment.authorUsername)}
      </span>
      <div>
        <div className="ec-comment__meta">
          {!comment.isDeleted && <span className="ec-comment__name">@{comment.authorUsername}</span>}
          <time className="ec-cap ec-subtle" dateTime={comment.date}>
            {formatRelative(comment.date)}
          </time>
        </div>
        <p className="ec-comment__text app-comment-text">{comment.text}</p>
        {!comment.isDeleted && (
          <div className="ec-comment__actions">
            <button
              ref={replyButton}
              className="ec-btn ec-btn--ghost ec-btn--sm"
              type="button"
              aria-expanded={isReplying}
              onClick={() => onReply(isReplying ? null : comment.id)}
            >
              <Icon name="reply" />
              <span>{labels.reply}</span>
            </button>
            {canRemove(comment) && (
              <button className="ec-btn ec-btn--ghost ec-btn--sm" type="button" onClick={() => onRemove(comment)}>
                <Icon name="trash" />
                <span>{labels.remove}</span>
              </button>
            )}
          </div>
        )}
        {isReplying && !comment.isDeleted && (
          <div style={{ marginTop: 8 }}>
            <CommentForm
              label={labels.replyLabel(comment.authorUsername)}
              submitLabel={labels.publishReply}
              pending={replyPending}
              autoFocus
              onCancel={cancelReply}
              onPublish={publishReply}
            />
          </div>
        )}
        {comment.replies.length > 0 && (
          <div className="ec-replies">
            {comment.replies.map((reply) => (
              <CommentNode key={reply.id} {...props} comment={reply} />
            ))}
          </div>
        )}
      </div>
    </article>
  )
}

type CommentFormProps = {
  label: string
  placeholder?: string
  submitLabel: string
  pending: boolean
  autoFocus?: boolean
  onCancel?: () => void
  onPublish: (text: string) => Promise<unknown>
}

function CommentForm({ label, placeholder, submitLabel, pending, autoFocus = false, onCancel, onPublish }: CommentFormProps) {
  const fieldId = useId()
  const errorId = `${fieldId}-error`
  const {
    register,
    handleSubmit,
    reset,
    setFocus,
    formState: { errors },
  } = useForm({ resolver: zodResolver(commentSchema), defaultValues: { text: '' } })

  useEffect(() => {
    if (autoFocus) setFocus('text')
  }, [autoFocus, setFocus])

  const textError = errors.text?.message

  async function publish({ text }: { text: string }) {
    if (pending) return
    try {
      await onPublish(text)
      reset({ text: '' })
    } catch {
      // the mutation reports the failure in a toast and keeps the draft
    }
  }

  return (
    <form className="ec-stack" style={gap(8)} noValidate onSubmit={handleSubmit(publish)}>
      <div className="ec-field">
        <label className="ec-label" htmlFor={fieldId}>
          {label}
        </label>
        <textarea
          className="ec-textarea"
          id={fieldId}
          rows={3}
          placeholder={placeholder}
          aria-invalid={textError ? true : undefined}
          aria-describedby={describedBy(textError && errorId)}
          {...register('text')}
        />
        <FieldError id={errorId} message={textError} />
      </div>
      <div className="ec-row ec-end" style={gap(8)}>
        {onCancel && (
          <button className="ec-btn ec-btn--secondary ec-btn--sm" type="button" onClick={onCancel} disabled={pending}>
            <span>{labels.cancelReply}</span>
          </button>
        )}
        <button className="ec-btn ec-btn--primary ec-btn--sm" type="submit" aria-busy={pending || undefined}>
          <Icon name={pending ? 'loader' : 'comment'} spin={pending} />
          <span>{submitLabel}</span>
        </button>
      </div>
    </form>
  )
}
