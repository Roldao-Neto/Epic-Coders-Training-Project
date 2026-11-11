import type { Me } from '@/api/types'
import { canModifyAuthored, parseRouteId } from './authorship'

const viewer = (id: number, role: Me['role']): Me => ({ id, username: 'u', email: 'u@example.com', role, githubName: null })

test('the author and any admin can modify an authored item, other users cannot', () => {
  expect(canModifyAuthored(viewer(2, 'user'), { authorId: 2 })).toBe(true)
  expect(canModifyAuthored(viewer(50, 'admin'), { authorId: 2 })).toBe(true)
  expect(canModifyAuthored(viewer(3, 'user'), { authorId: 2 })).toBe(false)
  expect(canModifyAuthored(viewer(3, 'user'), { authorId: null })).toBe(false)
})

test.each([
  ['12', 12],
  ['0', null],
  ['-1', null],
  ['1.5', null],
  ['abc', null],
  [undefined, null],
])('parseRouteId(%s) is %s', (raw, expected) => {
  expect(parseRouteId(raw)).toBe(expected)
})
