import { fireEvent, render, screen } from '@testing-library/react'
import { Reactions } from '@/components/Reactions'

test('buttons are labelled with their counts and not pressed by default', () => {
  render(<Reactions likes={48} dislikes={2} />)

  expect(screen.getByRole('group', { name: 'Avaliação' })).toHaveClass('ec-react')
  expect(screen.getByRole('button', { name: 'Curtir, 48 curtidas' })).toHaveAttribute('aria-pressed', 'false')
  expect(screen.getByRole('button', { name: 'Não curtir, 2 não curtidas' })).toHaveAttribute('aria-pressed', 'false')
})

test('singular counts and pressed state follow the reaction', () => {
  render(<Reactions likes={1} dislikes={1} liked disliked={false} />)

  expect(screen.getByRole('button', { name: 'Curtir, 1 curtida' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('button', { name: 'Não curtir, 1 não curtida' })).toHaveAttribute('aria-pressed', 'false')
})

test('clicks call the callbacks', () => {
  const onLike = vi.fn()
  const onDislike = vi.fn()
  render(<Reactions likes={3} dislikes={0} onLike={onLike} onDislike={onDislike} />)

  fireEvent.click(screen.getByRole('button', { name: 'Curtir, 3 curtidas' }))
  fireEvent.click(screen.getByRole('button', { name: 'Não curtir, 0 não curtidas' }))

  expect(onLike).toHaveBeenCalledOnce()
  expect(onDislike).toHaveBeenCalledOnce()
})

test('pending disables both buttons', () => {
  render(<Reactions likes={3} dislikes={0} pending />)

  for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled()
})

test('read-only shows the counts without buttons', () => {
  render(<Reactions likes={34} dislikes={3} readOnly />)

  const group = screen.getByRole('group', { name: 'Avaliação' })
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  expect(group).toHaveTextContent('34 curtidas')
  expect(group).toHaveTextContent('3 não curtidas')
})
