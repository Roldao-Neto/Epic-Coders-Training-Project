import { ApiError } from '@/api/http'
import { PageState } from '@/components/PageState'
import { ptBR } from '@/i18n/pt-BR'

type ApiErrorStateProps = {
  error: unknown
  onRetry?: () => void
}

export function ApiErrorState({ error, onRetry }: ApiErrorStateProps) {
  const status = error instanceof ApiError ? error.status : null
  if (status === 401) return <PageState variant="sessionExpired" />
  if (status === 403) return <PageState variant="forbidden" />
  if (status === 404) return <PageState variant="notFound" />

  const code = status === null ? ptBR.states.error.code : `${ptBR.states.error.code} ${status}`
  const detail = error instanceof ApiError ? error.detail : null
  return <PageState variant="error" code={code} detail={detail} onRetry={onRetry} />
}
