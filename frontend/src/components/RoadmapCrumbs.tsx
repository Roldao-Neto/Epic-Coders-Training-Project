import { Fragment } from 'react'
import { Link } from 'react-router'
import { ptBR } from '@/i18n/pt-BR'
import { Icon } from './Icon'
import { roadmapPath } from './paths'
import type { RoadmapAncestor } from './roadmapTree'

export type CrumbLink = { to: string; title: string }

type RoadmapCrumbsProps = { ancestors: RoadmapAncestor[]; trailing?: CrumbLink[]; current: string }

export function RoadmapCrumbs({ ancestors, trailing = [], current }: RoadmapCrumbsProps) {
  return (
    <nav className="ec-crumbs" aria-label={ptBR.breadcrumbs.label}>
      <Link to="/trilhas">{ptBR.nav.roadmaps}</Link>
      {ancestors.map((ancestor) => (
        <Fragment key={ancestor.id}>
          <Icon name="chevronRight" />
          <Link to={roadmapPath(ancestor.id)}>{ancestor.title}</Link>
        </Fragment>
      ))}
      {trailing.map((crumb) => (
        <Fragment key={crumb.to}>
          <Icon name="chevronRight" />
          <Link to={crumb.to}>{crumb.title}</Link>
        </Fragment>
      ))}
      <Icon name="chevronRight" />
      <span aria-current="page">{current}</span>
    </nav>
  )
}
