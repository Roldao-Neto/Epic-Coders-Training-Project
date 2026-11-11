import { expect, test, type Page, type Route } from '@playwright/test'

export const desktop = { width: 1440, height: 900 }
export const mobile = { width: 390, height: 844 }

export type ApiRequest = { route: Route; method: string; path: string; body: () => unknown }

export type ApiHandler = (request: ApiRequest) => Promise<void> | undefined

let unmockedRequests: string[] = []

export function failOnUnmockedRequests() {
  test.beforeEach(() => {
    unmockedRequests = []
  })

  test.afterEach(() => {
    expect(unmockedRequests).toEqual([])
  })
}

export function problem(route: Route, status: number, detail: string) {
  return route.fulfill({ status, contentType: 'application/problem+json', json: { title: 'Error', status, detail } })
}

export async function routeApi(page: Page, handle: ApiHandler) {
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    (route) => {
      const request = route.request()
      const method = request.method()
      const path = new URL(request.url()).pathname
      const handled = handle({ route, method, path, body: () => request.postDataJSON() })
      if (handled) return handled
      unmockedRequests.push(`${method} ${path}`)
      return problem(route, 501, `Unmocked ${method} ${path}`)
    },
  )
}

export const main = (page: Page) => page.locator('main')

export const toast = (page: Page, title: string) => page.locator('.ec-toast').filter({ hasText: title })
