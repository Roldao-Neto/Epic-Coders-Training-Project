import { Icon } from '@/components/Icon'

type FieldErrorProps = { id: string; message?: string }

export function FieldError({ id, message }: FieldErrorProps) {
  if (!message) return null
  return (
    <span className="ec-error" id={id}>
      <Icon name="alertCircle" size="sm" />
      {message}
    </span>
  )
}
