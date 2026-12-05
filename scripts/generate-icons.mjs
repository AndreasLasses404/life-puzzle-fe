// Renders public/icons/icon.svg to the PNG sizes the manifest and iOS need.
// Run after changing the SVG: node scripts/generate-icons.mjs
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { chromium } from '@playwright/test'

const dir = path.resolve(import.meta.dirname, '../public/icons')
const svg = await readFile(path.join(dir, 'icon.svg'), 'utf8')
const targets = [
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['apple-touch-icon.png', 180],
]

const browser = await chromium.launch()
try {
  for (const [file, size] of targets) {
    const page = await browser.newPage({ viewport: { width: size, height: size } })
    await page.setContent(
      `<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
    )
    await page.screenshot({ path: path.join(dir, file), omitBackground: false })
    await page.close()
    console.log(`${file} (${size}x${size})`)
  }
} finally {
  await browser.close()
}
