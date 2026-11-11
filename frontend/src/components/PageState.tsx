import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { loginUrl } from '@/api/auth'
import { Icon, type IconName } from '@/components/Icon'
import { roadmapsPath } from '@/components/paths'
import { ptBR } from '@/i18n/pt-BR'

export type PageStateVariant = 'empty' | 'error' | 'forbidden' | 'notFound' | 'sessionExpired' | 'uploadBlocked'

type Tone = 'neutral' | 'danger' | 'warning' | 'info'

const variantStyles: Record<PageStateVariant, { tone: Tone; icon: IconName }> = {
  empty: { tone: 'neutral', icon: 'empty' },
  error: { tone: 'danger', icon: 'error' },
  forbidden: { tone: 'warning', icon: 'lock' },
  notFound: { tone: 'neutral', icon: 'notFound' },
  sessionExpired: { tone: 'info', icon: 'session' },
  uploadBlocked: { tone: 'danger', icon: 'ban' },
}

type PageStateProps = {
  variant: PageStateVariant
  code?: string
  title?: string
  text?: string
  detail?: string | null
  action?: ReactNode
  onRetry?: () => void
  headingLevel?: 1 | 2
}

function defaultCode(variant: PageStateVariant): string | undefined {
  return variant === 'empty' ? undefined : ptBR.states[variant].code
}

function DefaultAction({ variant, onRetry }: Pick<PageStateProps, 'variant' | 'onRetry'>) {
  const location = useLocation()
  switch (variant) {
    case 'forbidden':
      return (
        <Link className="ec-btn ec-btn--secondary" to={roadmapsPath}>
          <Icon name="back" />
          <span>{ptBR.states.forbidden.action}</span>
        </Link>
      )
    case 'uploadBlocked':
      return (
        <Link className="ec-btn ec-btn--secondary" to={roadmapsPath}>
          <span>{ptBR.states.uploadBlocked.action}</span>
        </Link>
      )
    case 'notFound':
      return (
        <Link className="ec-btn ec-btn--secondary" to={roadmapsPath}>
          <Icon name="roadmaps" />
          <span>{ptBR.states.notFound.action}</span>
        </Link>
      )
    case 'sessionExpired':
      return (
        <a className="ec-btn ec-btn--primary" href={loginUrl(location.pathname + location.search)}>
          <Icon name="github" />
          <span>{ptBR.states.sessionExpired.action}</span>
        </a>
      )
    case 'error':
      return onRetry ? (
        <button className="ec-btn ec-btn--secondary" type="button" onClick={onRetry}>
          <Icon name="refresh" />
          <span>{ptBR.states.error.retry}</span>
        </button>
      ) : null
    case 'empty':
      return null
  }
}

export function PageState({ variant, code, title, text, detail, action, onRetry, headingLevel = 2 }: PageStateProps) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2'
  const { tone, icon } = variantStyles[variant]
  const eyebrow = code ?? defaultCode(variant)
  const resolvedAction = action ?? <DefaultAction variant={variant} onRetry={onRetry} />
  return (
    <section className={`ec-state ec-b-${tone}`}>
      {eyebrow && <span className="ec-eyebrow">{eyebrow}</span>}
      <span className="ec-state__icon">
        <Icon name={icon} />
      </span>
      <Heading className="ec-h2">{title ?? ptBR.states[variant].title}</Heading>
      <p>{text ?? ptBR.states[variant].text}</p>
      {detail && (
        <div className="ec-apierr" role="status">
          {detail}
        </div>
      )}
      <div className="ec-row ec-wrap justify-center">{resolvedAction}</div>
    </section>
  )
}
