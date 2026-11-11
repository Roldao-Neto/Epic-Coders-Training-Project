import { nextPosition } from '@/components/roadmapInput'

test('the next position follows the highest sibling, even after a gap', () => {
  expect(nextPosition([{ position: 3 }, { position: 2 }])).toBe(4)
})

test('the first sibling takes position 0', () => {
  expect(nextPosition([])).toBe(0)
})
