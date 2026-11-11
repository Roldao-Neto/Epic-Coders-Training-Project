import { render, screen } from '@testing-library/react'
import { VideoPlayer } from '@/components/VideoPlayer'

test('a YouTube URL embeds the no-cookie player titled by the video', () => {
  render(<VideoPlayer url="https://www.youtube.com/watch?v=dQw4w9WgXcQ" title="BFS: ideia e implementação" />)

  const iframe = screen.getByTitle('BFS: ideia e implementação')
  expect(iframe.tagName).toBe('IFRAME')
  expect(iframe).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
  expect(iframe).toHaveAttribute('allow', 'encrypted-media; picture-in-picture')
  expect(iframe).toHaveAttribute('allowfullscreen')
  expect(iframe).toHaveAttribute('sandbox', expect.stringContaining('allow-scripts'))
  expect(iframe).toHaveAttribute('referrerpolicy', 'strict-origin-when-cross-origin')
  expect(screen.getByRole('region', { name: 'Player do YouTube: BFS: ideia e implementação' })).toHaveClass('ec-player')
})

test('a non-YouTube URL opens the video in a new tab', () => {
  const { container } = render(<VideoPlayer url="https://vimeo.com/123" title="BFS" />)

  expect(container.querySelector('iframe')).toBeNull()
  const link = screen.getByRole('link', { name: /^Abrir vídeo\s*\(abre em nova aba\)$/ })
  expect(link).toHaveAttribute('href', 'https://vimeo.com/123')
  expect(link).toHaveAttribute('target', '_blank')
  expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  expect(link.closest('.ec-player')).not.toBeNull()
})

test('a non-http URL is not linked', () => {
  render(<VideoPlayer url="javascript:alert(1)" title="BFS" />)

  expect(screen.queryByRole('link')).not.toBeInTheDocument()
  expect(screen.getByText('Vídeo indisponível')).toBeInTheDocument()
})
