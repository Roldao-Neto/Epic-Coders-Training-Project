import { ApiError } from '@/api/http'
import { PageState } from '@/components/PageState'
import { ptBR } from '@/i18n/pt-BR'

type ApiErrorStateProps = {
  error: unknown
  title?: string
  onRetry?: () => void
  headingLevel?: 1 | 2
}

export function ApiErrorState({ error, title, onRetry, headingLevel }: ApiErrorStateProps) {
  const status = error instanceof ApiError ? error.status : null
  if (status === 401) return <PageState variant="sessionExpired" headingLevel={headingLevel} />
  if (status === 403) return <PageState variant="forbidden" headingLevel={headingLevel} />
  if (status === 404) return <PageState variant="notFound" headingLevel={headingLevel} />

  const code = status === null ? ptBR.states.error.code : `${ptBR.states.error.code} ${status}`
  const detail = error instanceof ApiError ? error.detail : null
  return (
    <PageState
      variant="error"
      code={code}
      title={title}
      detail={detail}
      onRetry={onRetry}
      headingLevel={headingLevel}
    />
  )
}
