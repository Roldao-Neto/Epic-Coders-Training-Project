import { mockFetch } from './fetchMock'

test('a response sequence answers in order and repeats the last one', async () => {
  mockFetch({
    'GET /api/teams': [
      { status: 200, body: [] },
      { status: 200, body: [{ id: 1 }] },
    ],
  })

  const bodies = []
  for (let request = 0; request < 3; request++) bodies.push(await (await fetch('/api/teams')).json())

  expect(bodies).toEqual([[], [{ id: 1 }], [{ id: 1 }]])
})
