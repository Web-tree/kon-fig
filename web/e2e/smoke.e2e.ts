import { expect, test } from '@playwright/test'

// Staging and production load assets from the release prefix; a local run
// (BASE_URL=http://localhost:3000) loads them from the origin.
const CDN_RELEASES = process.env.CDN_RELEASES ?? 'https://cdn.webtree.org/kon-fig/releases/'

test('home page renders its heading without errors', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin
  // Third-party hosts (fonts) are not ours to gate a release on.
  const own = (url: string) => url.startsWith(origin) || url.startsWith(CDN_RELEASES)
  const failures: string[] = []
  page.on('requestfailed', (r) => own(r.url()) && failures.push(`${r.url()} ${r.failure()?.errorText}`))
  page.on('response', (r) => own(r.url()) && r.status() >= 400 && failures.push(`${r.url()} ${r.status()}`))
  const pageErrors: string[] = []
  page.on('pageerror', (e) => pageErrors.push(e.message))

  const res = await page.goto('/', { waitUntil: 'load' })
  expect(res?.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('One configuration standard.')
  await expect(page.getByRole('img', { name: /smiling horse hugging a sliced fig/ })).toBeVisible()
  expect(failures).toEqual([])
  expect(pageErrors).toEqual([])
})

test('the provenance demo is interactive after hydration', async ({ page }) => {
  await page.goto('/', { waitUntil: 'load' })
  const scenarios = page.getByRole('group', { name: 'Scenario' })
  await scenarios.getByRole('button', { name: 'A hostile clone' }).click()
  await expect(scenarios.getByRole('button', { name: 'A hostile clone' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('untrusted-source').first()).toBeVisible()
  await scenarios.getByRole('button', { name: 'A new machine' }).click()
  await expect(page.getByText('ready: false')).toBeVisible()
})

test('client scripts load from the release CDN', async ({ page, baseURL }) => {
  test.skip(new URL(baseURL!).hostname === 'localhost', 'local builds serve assets from the origin')
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const srcs = await page.locator('script[src]').evaluateAll((els) => els.map((e) => (e as HTMLScriptElement).src))
  expect(srcs.length).toBeGreaterThan(0)
  for (const src of srcs) {
    expect(src).toMatch(/^https:\/\/cdn\.webtree\.org\/kon-fig\/releases\/v\d+\.\d+\.\d+\//)
    expect((await page.request.get(src)).status(), src).toBe(200)
  }
})

test('robots.txt and sitemap.xml are served from the origin', async ({ request }) => {
  const robots = await request.get('/robots.txt')
  expect(robots.status()).toBe(200)
  expect(await robots.text()).toContain('Sitemap: https://kon-fig.com/sitemap.xml')
  const sitemap = await request.get('/sitemap.xml')
  expect(sitemap.status()).toBe(200)
  expect(await sitemap.text()).toContain('<loc>https://kon-fig.com/</loc>')
})
