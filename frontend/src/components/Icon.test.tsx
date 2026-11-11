import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { Icon } from '@/components/Icon'

function renderIcon(ui: ReactElement) {
  const { container } = render(ui)
  const svg = container.querySelector('svg')
  if (!svg) throw new Error('Icon rendered no svg')
  return svg
}

test('is decorative and uses the design viewBox', () => {
  const svg = renderIcon(<Icon name="roadmaps" />)
  expect(svg).toHaveAttribute('aria-hidden', 'true')
  expect(svg).toHaveAttribute('viewBox', '0 0 24 24')
  expect(svg).toHaveAttribute('class', 'ec-icon')
})

test.each([
  ['sm', 'ec-icon ec-icon--sm'],
  ['lg', 'ec-icon ec-icon--lg'],
] as const)('size %s adds its modifier class', (size, expectedClass) => {
  expect(renderIcon(<Icon name="menu" size={size} />)).toHaveAttribute('class', expectedClass)
})

test('github mark is filled instead of stroked', () => {
  const path = renderIcon(<Icon name="github" />).querySelector('path')
  expect(path).toHaveAttribute('fill', 'currentColor')
  expect(path).toHaveAttribute('stroke', 'none')
})

test('spin adds the spinner class used by busy buttons', () => {
  const svg = renderIcon(<Icon name="loader" size="sm" spin />)
  expect(svg).toHaveAttribute('class', 'ec-icon ec-icon--sm ec-icon--spin')
  expect(svg.querySelector('path')).toHaveAttribute('d', 'M12 3a9 9 0 1 0 9 9')
})

test('verdict icons copy the design shapes', () => {
  const svg = renderIcon(<Icon name="memoryLimit" />)
  expect(svg.querySelector('rect')).toHaveAttribute('width', '12')
  expect(svg.querySelector('path')).toHaveAttribute(
    'd',
    'M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3',
  )
})
