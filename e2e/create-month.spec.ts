import { expect, test } from '@playwright/test'
import { mockApi } from './fixtures/mockApi'

test('creates January from December without one unticked entry', async ({ page }) => {
  await mockApi(page)
  await page.goto('/hushall/11111111-1111-4111-8111-111111111111/ekonomi/manad/2027-01')

  await expect(page.getByText(/januari 2027 finns inte än/)).toBeVisible()
  await page.getByRole('button', { name: 'Skapa januari' }).click()

  await expect(page.getByLabel('Kopiera från december 2026')).toBeVisible()
  await page.getByRole('checkbox', { name: 'El Anna' }).click()
  await page.getByRole('button', { name: 'Skapa månad' }).click()

  await expect(page.getByText('Hyra').locator('visible=true').first()).toBeVisible()
  await expect(page.getByText('Försäkring').locator('visible=true').first()).toBeVisible()
  await expect(page.getByText('El', { exact: true }).locator('visible=true')).toHaveCount(0)
})
