import { screen, within } from '@testing-library/react'
import { ptBR } from '@/i18n/pt-BR'
import { renderWithProviders } from '@/test/renderWithProviders'
import { RoadmapCrumbs } from './RoadmapCrumbs'

test('crumbs link Trilhas and every ancestor, the current item is the page', () => {
  renderWithProviders(
    <RoadmapCrumbs
      ancestors={[
        { id: 1, title: 'Grafos' },
        { id: 3, title: 'Caminhos mínimos' },
      ]}
      current="Dijkstra"
    />,
  )

  const crumbs = screen.getByRole('navigation', { name: ptBR.breadcrumbs.label })
  const links = within(crumbs).getAllByRole('link')
  expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
    ['Trilhas', '/trilhas'],
    ['Grafos', '/trilhas/1'],
    ['Caminhos mínimos', '/trilhas/3'],
  ])
  expect(within(crumbs).getByText('Dijkstra')).toHaveAttribute('aria-current', 'page')
  expect(crumbs.querySelectorAll('svg')).toHaveLength(3)
})

test('a root roadmap shows Trilhas and the current title only', () => {
  renderWithProviders(<RoadmapCrumbs ancestors={[]} current="Grafos" />)

  const crumbs = screen.getByRole('navigation', { name: ptBR.breadcrumbs.label })
  expect(within(crumbs).getAllByRole('link')).toHaveLength(1)
  expect(within(crumbs).getByText('Grafos')).toHaveAttribute('aria-current', 'page')
})

test('trailing links follow the roadmap ancestors before the current item', () => {
  renderWithProviders(
    <RoadmapCrumbs
      ancestors={[{ id: 9, title: 'BFS' }]}
      trailing={[{ to: '/videos/11', title: 'BFS: ideia' }]}
      current="Editar"
    />,
  )

  const crumbs = screen.getByRole('navigation', { name: ptBR.breadcrumbs.label })
  expect(within(crumbs).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
    '/trilhas',
    '/trilhas/9',
    '/videos/11',
  ])
  expect(within(crumbs).getByText('Editar')).toHaveAttribute('aria-current', 'page')
})
