import { settleAll } from '@/components/settleAll'

test('resolves every value in order', async () => {
  await expect(settleAll([Promise.resolve(1), Promise.resolve(2)])).resolves.toEqual([1, 2])
})

test('waits for every task before reporting the first failure', async () => {
  let slowFinished = false
  const slow = new Promise<number>((resolve) =>
    setTimeout(() => {
      slowFinished = true
      resolve(2)
    }, 10),
  )
  await expect(settleAll([Promise.reject(new Error('first')), slow])).rejects.toThrow('first')
  expect(slowFinished).toBe(true)
})
