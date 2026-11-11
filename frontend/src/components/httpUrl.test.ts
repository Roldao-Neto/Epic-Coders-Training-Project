import { httpUrl } from './httpUrl'

test.each([
  ['https://codeforces.com/problemset/problem/1/A', 'https://codeforces.com/problemset/problem/1/A'],
  ['http://example.com', 'http://example.com/'],
  ['javascript:alert(1)', null],
  ['data:text/html,x', null],
  ['statements/maze.pdf', null],
  ['', null],
])('httpUrl(%s) is %s', (text, expected) => {
  expect(httpUrl(text)).toBe(expected)
})
