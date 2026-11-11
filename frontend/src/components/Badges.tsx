import { Link } from 'react-router'
import type { Question, Team, VideoStatus } from '@/api/types'
import { Icon, type IconName } from '@/components/Icon'
import { teamPath } from '@/components/paths'
import { ptBR } from '@/i18n/pt-BR'

type BadgeTone = 'success' | 'neutral' | 'warning' | 'danger' | 'brand' | 'info'

type BadgeProps = { tone: BadgeTone; icon: IconName; text: string }

function Badge({ tone, icon, text }: BadgeProps) {
  return (
    <span className={`ec-badge ec-b-${tone}`}>
      <Icon name={icon} />
      {text}
    </span>
  )
}

export function AccessBadge({ isOpenAccess }: { isOpenAccess: boolean }) {
  return isOpenAccess ? (
    <Badge tone="success" icon="globe" text={ptBR.badges.openAccess} />
  ) : (
    <Badge tone="neutral" icon="lock" text={ptBR.badges.restricted} />
  )
}

export function VideoStatusBadge({ status }: { status: VideoStatus }) {
  if (status === 'Pending') return <Badge tone="warning" icon="clock" text={ptBR.badges.pending} />
  if (status === 'Rejected') return <Badge tone="danger" icon="xCircle" text={ptBR.badges.rejected} />
  return null
}

type QuestionKindBadgesProps = { question: Pick<Question, 'isExternal' | 'videoSolutionId'> }

export function QuestionKindBadges({ question }: QuestionKindBadgesProps) {
  return (
    <>
      {question.isExternal ? (
        <Badge tone="neutral" icon="external" text={ptBR.badges.recommended} />
      ) : (
        <Badge tone="brand" icon="questions" text={ptBR.badges.authored} />
      )}
      {question.videoSolutionId !== null && <Badge tone="info" icon="video" text={ptBR.badges.videoSolution} />}
    </>
  )
}

export function BannedBadge() {
  return <Badge tone="danger" icon="ban" text={ptBR.badges.banned} />
}

export function UploadBanBadge() {
  return <Badge tone="danger" icon="ban" text={ptBR.badges.bannedFromVideos} />
}

export function TeamBadge({ team }: { team: Pick<Team, 'id' | 'name'> }) {
  return (
    <Link className="ec-badge ec-b-neutral app-badge-link" to={teamPath(team.id)}>
      <Icon name="teams" />
      {ptBR.profile.team(team.name)}
    </Link>
  )
}
