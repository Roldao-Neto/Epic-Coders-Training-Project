import type { CSSProperties, ReactNode } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { isSafeReturnUrl, loginUrl } from '@/api/auth'
import { gap } from '@/components/gap'
import { Icon, type IconName } from '@/components/Icon'
import { roadmapsPath } from '@/components/paths'
import { ptBR } from '@/i18n/pt-BR'
import { useSession } from '@/auth/session'

const texts = ptBR.login

type LoginError = keyof typeof texts.errors

function loginErrorFrom(value: string | null): LoginError | null {
  if (value === null) return null
  return value === 'deactivated' ? 'deactivated' : 'failed'
}

function landingPathFor(returnUrl: string | null): string {
  if (!isSafeReturnUrl(returnUrl)) return roadmapsPath
  const pathname = new URL(returnUrl, window.location.origin).pathname
  return pathname === '/' ? roadmapsPath : returnUrl
}

export function LoginPage() {
  const [searchParams] = useSearchParams()
  const { data: session } = useSession()
  const returnUrl = searchParams.get('returnUrl')
  const loginError = loginErrorFrom(searchParams.get('loginError'))

  if (session) return <Navigate replace to={landingPathFor(returnUrl)} />

  return (
    <div className="ec-frame app-frame">
      <div className="ec-hero">
        <div className="ec-stack" style={gap(24)}>
          <Link className="ec-logo" to="/">
            <span className="ec-logo__mark">
              <Icon name="logo" />
            </span>
            {ptBR.appName}
          </Link>
          <span className="ec-eyebrow">{texts.eyebrow}</span>
          <h1 className="ec-h1 app-hero-title">{texts.title}</h1>
          <p className="ec-lead" style={{ maxWidth: '52ch' }}>
            {texts.lead}
          </p>
          <div className="ec-stack" style={{ ...gap(10), maxWidth: 360 }}>
            {loginError && (
              <div className="ec-alert ec-b-danger" role="alert">
                <Icon name="error" />
                <div className="ec-alert__msg">{texts.errors[loginError]}</div>
              </div>
            )}
            <a className="ec-btn ec-btn--primary ec-btn--lg" href={loginUrl(returnUrl)} style={{ width: '100%' }}>
              <Icon name="github" />
              <span>{texts.signIn}</span>
            </a>
            <span className="ec-cap ec-subtle">{texts.githubOnly}</span>
          </div>
          <Link className="ec-sm" to={roadmapsPath} style={{ fontWeight: 600 }}>
            {texts.openRoadmaps}
          </Link>
        </div>
        <div className="ec-hero__panel ec-stack" style={gap(20)}>
          <LoginTerminal />
          <LoginFeatures />
        </div>
      </div>
    </div>
  )
}

const terminalLines: { verdictClass: string; icon: IconName; code: string; name: string; result: string }[] = [
  { verdictClass: 'ec-v-wa', icon: 'wrongAnswer', code: 'WA', name: texts.terminal.wrongAnswer, result: texts.terminal.wrongAnswerTest },
  { verdictClass: 'ec-v-tle', icon: 'timeLimit', code: 'TLE', name: texts.terminal.timeLimit, result: texts.terminal.timeLimitTest },
  { verdictClass: 'ec-v-ac', icon: 'accepted', code: 'AC', name: texts.terminal.accepted, result: texts.terminal.acceptedTests },
]

function LoginTerminal() {
  return (
    <div className="ec-term" aria-hidden="true">
      <div>
        <span style={{ color: 'var(--brand-ink)' }}>$</span> {texts.terminal.command}
      </div>
      {terminalLines.map((line) => (
        <div key={line.code} className="ec-row" style={{ ...gap(8), marginTop: 6 }}>
          <span className={`ec-verdict ${line.verdictClass}`} title={line.name}>
            <Icon name={line.icon} />
            <span>{line.code}</span>
            <span className="ec-sr"> — {line.name}</span>
          </span>{' '}
          <span>{line.result}</span>
        </div>
      ))}
    </div>
  )
}

const featureIconStyle = {
  width: 36,
  height: 36,
  '--bbg': 'var(--brand-soft)',
  '--bfg': 'var(--brand-ink)',
} as CSSProperties

function LoginFeatures() {
  const { features } = texts
  const items: { icon: IconName; title: string; text: ReactNode }[] = [
    {
      icon: 'roadmaps',
      title: features.roadmapsTitle,
      text: (
        <>
          {features.roadmapsTextBefore}
          <span className="ec-mono">{features.roadmapsTextCode}</span>
          {features.roadmapsTextAfter}
        </>
      ),
    },
    { icon: 'questions', title: features.questionsTitle, text: features.questionsText },
    { icon: 'teams', title: features.teamsTitle, text: features.teamsText },
  ]

  return (
    <ul className="ec-stack" style={{ ...gap(16), listStyle: 'none', padding: 0 }}>
      {items.map((item) => (
        <li key={item.icon} className="ec-row ec-start" style={gap(12)}>
          <span className="ec-state__icon" style={featureIconStyle}>
            <Icon name={item.icon} size="sm" />
          </span>
          <div>
            <div className="ec-h3">{item.title}</div>
            <div className="ec-sm ec-muted">{item.text}</div>
          </div>
        </li>
      ))}
    </ul>
  )
}
