import { isSafeReturnUrl } from '@/api/auth'
import type { Me } from '@/api/types'
import type { IconName } from '@/components/Icon'
import { myProfilePath } from '@/components/paths'
import { ptBR } from '@/i18n/pt-BR'

export type NavItem = {
  to: string
  icon: IconName
  label: string
  shortLabel: string
  end?: boolean
}

const labels = ptBR.nav

const roadmaps: NavItem = { to: '/trilhas', icon: 'roadmaps', label: labels.roadmaps, shortLabel: labels.roadmaps }
const questions: NavItem = { to: '/questoes', icon: 'questions', label: labels.questions, shortLabel: labels.questions }
const teams: NavItem = { to: '/times', icon: 'teams', label: labels.teams, shortLabel: labels.teams }
const groups: NavItem = { to: '/grupos', icon: 'groups', label: labels.groups, shortLabel: labels.groupsShort }
const profile: NavItem = {
  to: myProfilePath,
  icon: 'profile',
  label: labels.profile,
  shortLabel: labels.profileShort,
  end: true,
}
const moderation: NavItem = {
  to: '/moderacao',
  icon: 'moderation',
  label: labels.moderation,
  shortLabel: labels.moderation,
}

const userItems = [roadmaps, questions, teams, groups, profile]
const adminItems = [roadmaps, questions, moderation]

export function loginRedirectPath(returnPath: string): string {
  return isSafeReturnUrl(returnPath) ? `/?returnUrl=${encodeURIComponent(returnPath)}` : '/'
}

function visitorItem(item: NavItem): NavItem {
  return item === roadmaps ? item : { ...item, to: loginRedirectPath(item.to) }
}

export function navItemsFor(session: Me | null): NavItem[] {
  if (session === null) return userItems.map(visitorItem)
  return session.role === 'admin' ? adminItems : userItems
}
