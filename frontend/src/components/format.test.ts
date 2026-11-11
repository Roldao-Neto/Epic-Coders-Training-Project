import {
  formatDate,
  formatDuration,
  formatPosition,
  formatRelative,
  formatTotalDuration,
  parseDuration,
} from '@/components/format'

test('formats an ISO date as dd/mm/aaaa', () => {
  expect(formatDate('2026-03-05T12:00:00Z')).toBe('05/03/2026')
})

test.each([
  [0, '00:00'],
  [381, '06:21'],
  [3599, '59:59'],
  [3600, '1:00:00'],
  [4322, '1:12:02'],
])('formatDuration(%i) is %s', (seconds, expected) => {
  expect(formatDuration(seconds)).toBe(expected)
})

test.each([
  [0, '0min'],
  [2700, '45min'],
  [3600, '1h 00min'],
  [25500, '7h 05min'],
  [3590, '1h 00min'],
])('formatTotalDuration(%i) is %s', (seconds, expected) => {
  expect(formatTotalDuration(seconds)).toBe(expected)
})

test.each([
  [0, '01'],
  [8, '09'],
  [11, '12'],
])('formatPosition(%i) is %s', (index, expected) => {
  expect(formatPosition(index)).toBe(expected)
})

const now = new Date('2026-11-11T12:00:00Z')

test.each([
  ['2026-11-11T11:59:30Z', 'agora'],
  ['2026-11-11T12:00:05Z', 'agora'],
  ['2026-11-11T11:15:00Z', 'há 45 min'],
  ['2026-11-11T08:00:00Z', 'há 4 h'],
  ['2026-11-10T11:00:00Z', 'há 1 dia'],
  ['2026-11-01T12:00:00Z', 'há 10 dias'],
  ['2026-09-01T12:00:00Z', '01/09/2026'],
])('formatRelative(%s) is %s', (iso, expected) => {
  expect(formatRelative(iso, now)).toBe(expected)
})

test.each([
  ['06:21', 381],
  ['6:21', 381],
  [' 18:42 ', 1122],
  ['75:00', 4500],
  ['1:12:02', 4322],
  ['00:00', 0],
])('parseDuration(%s) is %i', (text, expected) => {
  expect(parseDuration(text)).toBe(expected)
})

test.each(['', '6', '6:6', '06:60', '1:60:00', 'ab:cd', '-1:00', '1:00:00:00', '6.21'])(
  'parseDuration(%s) is null',
  (text) => {
    expect(parseDuration(text)).toBeNull()
  },
)
