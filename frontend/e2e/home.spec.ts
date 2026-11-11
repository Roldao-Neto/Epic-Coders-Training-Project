import { expect, test } from '@playwright/test'

test('home shows the app name', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Epic Coders' })).toBeVisible()
})
