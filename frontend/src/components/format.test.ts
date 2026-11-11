import { formatDate } from '@/components/format'

test('formats an ISO date as dd/mm/aaaa', () => {
  expect(formatDate('2026-03-05T12:00:00Z')).toBe('05/03/2026')
})
