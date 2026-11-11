import { expect, test, type Page } from '@playwright/test'

type Role = 'user' | 'admin'

const desktop = { width: 1440, height: 900 }
const mobile = { width: 390, height: 844 }

function sessionFor(role: Role) {
  return { id: 1, username: 'ada', email: 'ada@example.com', role, githubName: 'Ada Lovelace' }
}

async function mockSession(page: Page, role: Role | null) {
  let session = role && sessionFor(role)
  await page.route('**/api/auth/me', (route) =>
    session
      ? route.fulfill({ json: session })
      : route.fulfill({ status: 401, contentType: 'application/problem+json', json: { title: 'Unauthorized', status: 401 } }),
  )
  await page.route('**/api/roadmaps', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/auth/logout', (route) => {
    session = null
    return route.fulfill({ status: 204 })
  })
}

function sidebarNav(page: Page) {
  return page.locator('aside.ec-sidebar').getByRole('navigation', { name: 'Principal' })
}

test.describe('visitor', () => {
  test.beforeEach(async ({ page }) => {
    await mockSession(page, null)
  })

  test('sees the login page with the GitHub link', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Treine para a Maratona com a equipe Epic Coders.')
    const signIn = page.getByRole('link', { name: 'Entrar com GitHub' })
    await expect(signIn).toHaveAttribute('href', /^\/api\/auth\/login/)
  })

  test('sees the deactivated alert', async ({ page }) => {
    await page.goto('/?loginError=deactivated')
    await expect(page.getByRole('alert')).toHaveText('Sua conta está desativada. Fale com a coordenação para reativá-la.')
  })

  test('reaches the login button with Tab and a visible focus outline', async ({ page }) => {
    await page.goto('/')
    const signIn = page.getByRole('link', { name: 'Entrar com GitHub' })
    await expect(signIn).toBeVisible()
    for (let presses = 0; presses < 10; presses++) {
      await page.keyboard.press('Tab')
      if (await signIn.evaluate((element) => element === document.activeElement)) break
    }
    await expect(signIn).toBeFocused()
    const outline = await signIn.evaluate((element) => getComputedStyle(element).outlineStyle)
    expect(outline).toBe('solid')
  })
})

test.describe('user session', () => {
  test.use({ viewport: desktop })

  test('lands on trilhas with five sidebar items and signs out', async ({ page }) => {
    await mockSession(page, 'user')
    await page.goto('/')
    await expect(page).toHaveURL(/\/trilhas$/)
    await expect(sidebarNav(page).getByRole('link')).toHaveText(['Trilhas', 'Questões', 'Times', 'Grupos de estudo', 'Meu perfil'])
    await page.getByRole('button', { name: 'Sair' }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Treine para a Maratona com a equipe Epic Coders.')
  })
})

test.describe('admin session', () => {
  test.use({ viewport: desktop })

  test('sees the admin nav and badge', async ({ page }) => {
    await mockSession(page, 'admin')
    await page.goto('/trilhas')
    await expect(sidebarNav(page).getByRole('link')).toHaveText(['Trilhas', 'Questões', 'Moderação'])
    await expect(page.locator('aside.ec-sidebar').getByText('Administrador')).toBeVisible()
  })
})

test.describe('mobile', () => {
  test.use({ viewport: mobile })

  test('shows the bottomnav and toggles the drawer', async ({ page }) => {
    await mockSession(page, 'user')
    await page.goto('/trilhas')
    await expect(page.locator('nav.ec-bottomnav')).toBeVisible()
    await expect(page.locator('div.ec-app > aside.ec-sidebar')).toBeHidden()
    const openMenu = page.getByRole('button', { name: 'Abrir menu' })
    await openMenu.click()
    const drawer = page.getByRole('dialog', { name: 'Menu' })
    await expect(drawer).toBeVisible()
    await expect(drawer.getByRole('link', { name: 'Meu perfil' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(drawer).toBeHidden()
    await expect(openMenu).toBeFocused()
  })
})
