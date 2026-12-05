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
