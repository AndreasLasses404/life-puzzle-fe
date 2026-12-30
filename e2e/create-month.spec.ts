import { expect, test, type Locator, type Page } from '@playwright/test'
import { household } from '../src/test/msw/fixtures'
import { mockApi } from './fixtures/mockApi'

const january = `/hushall/${household.id}/ekonomi/manad/2027-01`

/** Take the entry that is on screen. */
const visible = (page: Page, text: string): Locator =>
  page.getByText(text, { exact: true }).locator('visible=true')

test.beforeEach(async ({ page }) => {
  await mockApi(page)
})

test('creates January as a copy of December in one click', async ({ page }) => {
  await page.goto(january)

  await expect(page.getByText(/januari 2027 finns inte än/)).toBeVisible()
  await page.getByRole('button', { name: 'Skapa januari' }).click()

  await expect(visible(page, 'Hyra').first()).toBeVisible()
  await expect(visible(page, 'Försäkring').first()).toBeVisible()
  // Anna's own entries are not listed, only her totals under "Resten av hushållet".
  await expect(page.getByRole('region', { name: 'Resten av hushållet' })).toBeVisible()
})

test('creates an empty January from the plain form', async ({ page }) => {
  await page.goto(january)

  await page.getByRole('button', { name: 'Skapa tom månad' }).click()
  await expect(page.getByLabel('Matbudget')).toHaveValue('8000')
  await page.getByRole('button', { name: 'Skapa månad' }).click()

  await expect(page.getByText(/januari 2027 finns inte än/)).toBeHidden()
  await expect(page.getByRole('button', { name: 'Skapa månad' })).toBeHidden()
  await expect(visible(page, 'Hyra')).toHaveCount(0)
})
