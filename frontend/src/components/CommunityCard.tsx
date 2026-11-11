import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { gap } from '@/components/gap'
import { Icon } from '@/components/Icon'

type CommunityCardGridProps = { marginTop?: number; children: ReactNode }

export function CommunityCardGrid({ marginTop = 0, children }: CommunityCardGridProps) {
  return (
    <ul className="ec-grid" style={{ listStyle: 'none', padding: 0, marginTop }}>
      {children}
    </ul>
  )
}

type CommunityCardProps = {
  name: string
  to: string
  action?: ReactNode
  children: ReactNode
}

export function CommunityCard({ name, to, action, children }: CommunityCardProps) {
  return (
    <li className="ec-card ec-stack" style={gap(12)}>
      <div className="ec-row ec-between">
        <h2 className="ec-h3">
          <Link className="app-card-link" to={to}>
            {name}
          </Link>
        </h2>
        {action}
      </div>
      {children}
    </li>
  )
}

type JoinButtonProps = { label: string; joining: boolean; onJoin: () => void }

export function JoinButton({ label, joining, onJoin }: JoinButtonProps) {
  return (
    <button
      className="ec-btn ec-btn--secondary ec-btn--sm"
      type="button"
      aria-busy={joining || undefined}
      onClick={joining ? undefined : onJoin}
    >
      <Icon name={joining ? 'loader' : 'join'} spin={joining} />
      <span>{label}</span>
    </button>
  )
}
