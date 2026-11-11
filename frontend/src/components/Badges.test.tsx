import { render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import {
  AccessBadge,
  BannedBadge,
  QuestionKindBadges,
  TeamBadge,
  UploadBanBadge,
  VideoStatusBadge,
} from '@/components/Badges'

function expectBadge(text: string, toneClass: string, iconPath: string) {
  const badge = screen.getByText(text)
  expect(badge).toHaveClass('ec-badge', toneClass)
  const icon = badge.querySelector('svg')
  expect(icon).toHaveAttribute('aria-hidden', 'true')
  expect(icon?.querySelector(`path[d="${iconPath}"]`)).not.toBeNull()
}

test.each<[ReactElement, string, string, string]>([
  [<AccessBadge key="open" isOpenAccess />, 'Acesso aberto', 'ec-b-success', 'M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18'],
  [<AccessBadge key="restricted" isOpenAccess={false} />, 'Restrita', 'ec-b-neutral', 'M8 11V8a4 4 0 0 1 8 0v3'],
  [<VideoStatusBadge key="pending" status="Pending" />, 'Pendente de aprovação', 'ec-b-warning', 'M12 7v5l3 2'],
  [<VideoStatusBadge key="rejected" status="Rejected" />, 'Rejeitado', 'ec-b-danger', 'm9 9 6 6M15 9l-6 6'],
  [<BannedBadge key="banned" />, 'Banido', 'ec-b-danger', 'm5.6 5.6 12.8 12.8'],
  [<UploadBanBadge key="uploadBan" />, 'Proibido de enviar vídeos', 'ec-b-danger', 'm5.6 5.6 12.8 12.8'],
])('renders a badge with icon and text', (badge, text, toneClass, iconPath) => {
  render(badge)
  expectBadge(text, toneClass, iconPath)
})

test('approved videos have no badge', () => {
  const { container } = render(<VideoStatusBadge status="Approved" />)
  expect(container).toBeEmptyDOMElement()
})

test('authored question without video solution shows only Autoral', () => {
  render(<QuestionKindBadges question={{ isExternal: false, videoSolutionId: null }} />)
  expectBadge('Autoral', 'ec-b-brand', 'M14 3v4h4M10 12l-2 2 2 2M14 12l2 2-2 2')
  expect(screen.queryByText('Recomendada')).not.toBeInTheDocument()
  expect(screen.queryByText('Vídeo-solução')).not.toBeInTheDocument()
})

test('external question with video solution shows Recomendada and Vídeo-solução', () => {
  render(<QuestionKindBadges question={{ isExternal: true, videoSolutionId: 7 }} />)
  expectBadge('Recomendada', 'ec-b-neutral', 'M14 4h6v6M20 4 10 14M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5')
  expectBadge('Vídeo-solução', 'ec-b-info', 'm16 10 5-3v10l-5-3')
  expect(screen.queryByText('Autoral')).not.toBeInTheDocument()
})

test('team badge links to the team detail', () => {
  render(
    <MemoryRouter>
      <TeamBadge team={{ id: 4, name: 'Segfault Sem Fim' }} />
    </MemoryRouter>,
  )
  expectBadge('Time: Segfault Sem Fim', 'ec-b-neutral', 'M2.5 20a6.5 6.5 0 0 1 13 0M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8')
  expect(screen.getByRole('link', { name: 'Time: Segfault Sem Fim' })).toHaveAttribute('href', '/times/4')
})
