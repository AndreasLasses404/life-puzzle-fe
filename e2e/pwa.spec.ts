import { expect, test } from '@playwright/test'

type Manifest = {
  display: string
  start_url: string
  icons: { src: string; sizes: string; purpose?: string }[]
}

test('is installable: manifest opens standalone and every icon is served', async ({
  page,
  request,
}) => {
  await page.goto('/')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(href).toBeTruthy()

  const manifest = (await (await request.get(href ?? '')).json()) as Manifest
  expect(manifest.display).toBe('standalone')
  expect(manifest.start_url).toBe('/')
  expect(manifest.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']))
  expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true)

  const appleIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
  for (const src of [...manifest.icons.map((i) => i.src), appleIcon ?? '']) {
    const res = await request.get(src)
    expect(res.status(), src).toBe(200)
    expect(res.headers()['content-type'], src).toContain('image/png')
  }
})

test('app colours match the design', async ({ page, request }) => {
  await page.goto('/')
  const href = (await page.locator('link[rel="manifest"]').getAttribute('href')) ?? ''
  const manifest = (await (await request.get(href)).json()) as {
    theme_color: string
    background_color: string
  }
  expect(manifest.theme_color).toBe('#F8F1EC')
  expect(manifest.background_color).toBe('#F8F1EC')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#F8F1EC')
  // Without viewport-fit=cover iOS reports a zero safe-area inset and the bar sits under the home indicator.
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    'content',
    /viewport-fit=cover/,
  )
  const font = await request.get('/fonts/plus-jakarta-sans-latin-wght-normal.woff2')
  expect(font.status()).toBe(200)
  expect(font.headers()['content-type']).toContain('font/woff2')
})
