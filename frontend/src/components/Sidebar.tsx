import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import { loginUrl } from '@/api/auth'
import type { Me } from '@/api/types'
import { useLogout } from '@/auth/session'
import { gap } from '@/components/gap'
import { Icon } from '@/components/Icon'
import { displayNameOf, initialsOf } from '@/components/userName'
import type { NavItem } from '@/components/navigation'
import { ptBR } from '@/i18n/pt-BR'

type SidebarProps = {
  items: NavItem[]
  session: Me | null | undefined
  onClose?: () => void
}

export function Sidebar({ items, session, onClose }: SidebarProps) {
  const logo = (
    <Link className={onClose ? 'ec-logo ec-grow' : 'ec-logo'} to="/trilhas">
      <span className="ec-logo__mark">
        <Icon name="logo" />
      </span>
      {ptBR.appName}
    </Link>
  )

  return (
    <aside className="ec-sidebar">
      {onClose ? (
        <div className="ec-row ec-start" style={gap(4)}>
          {logo}
          <button className="ec-btn ec-btn--ghost ec-btn--icon" type="button" aria-label={ptBR.nav.closeMenu} onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
      ) : (
        logo
      )}
      <nav className="ec-nav" aria-label={ptBR.nav.label}>
        {items.map((item) => (
          <NavLink key={item.icon} className="ec-nav__item" to={item.to} end={item.end}>
            <Icon name={item.icon} />
            {item.label}
          </NavLink>
        ))}
      </nav>
      {session === null && <VisitorBox />}
      {session && <UserBox session={session} />}
    </aside>
  )
}

function VisitorBox() {
  const location = useLocation()
  return (
    <div className="ec-userbox">
      <a className="ec-btn ec-btn--primary ec-btn--sm" href={loginUrl(location.pathname + location.search)}>
        <Icon name="github" />
        <span>{ptBR.login.signIn}</span>
      </a>
    </div>
  )
}

function UserBox({ session }: { session: Me }) {
  const logout = useLogout()
  const navigate = useNavigate()
  const displayName = displayNameOf(session)

  function signOut() {
    logout.mutate(undefined, { onSuccess: () => navigate('/') })
  }

  return (
    <div className="ec-userbox">
      <div className="ec-row" style={gap(10)}>
        <span className="ec-avatar" aria-hidden="true">
          {initialsOf(displayName)}
        </span>
        <div className="ec-grow">
          <div className="ec-sm ec-trunc" style={{ fontWeight: 600 }}>
            {displayName}
          </div>
          <div className="ec-mono ec-subtle">@{session.username}</div>
        </div>
      </div>
      {session.role === 'admin' && (
        <span className="ec-badge ec-b-brand">
          <Icon name="moderation" />
          {ptBR.nav.admin}
        </span>
      )}
      <button
        className="ec-btn ec-btn--secondary ec-btn--sm"
        type="button"
        style={{ justifyContent: 'flex-start' }}
        onClick={signOut}
        disabled={logout.isPending}
      >
        <Icon name="logout" />
        <span>{ptBR.nav.logout}</span>
      </button>
    </div>
  )
}
