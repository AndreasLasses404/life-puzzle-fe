import { expect, test, type Locator, type Page } from '@playwright/test'
import { mockApi } from './fixtures/mockApi'

/** The month screen renders a phone and a desktop layout; only one is visible. */
const visible = (page: Page, text: string | RegExp): Locator =>
  page.getByText(text).locator('visible=true').first()

test.beforeEach(async ({ page }) => {
  await mockApi(page)
})

test('lands on the current month of the household', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/hushall\/[0-9a-f-]+\/manad\/\d{4}-\d{2}$/)
})

test('quick add: a new expense appears and the transfer changes', async ({ page, isMobile }) => {
  await page.goto('/hushall/11111111-1111-4111-8111-111111111111/manad/2026-12')
  await expect(visible(page, 'Hyra')).toBeVisible()
  await expect(visible(page, /1\s240\s?kr/)).toBeVisible()

  await page
    .getByRole('button', { name: isMobile ? 'Lägg till' : '+ Lägg till' })
    .last()
    .click()
  await page.getByLabel('Belopp').fill('450')
  await page.getByLabel('Beskrivning').fill('Internet')
  await page.getByRole('dialog').getByRole('button', { name: 'Lägg till', exact: true }).click()

  await expect(visible(page, 'Internet')).toBeVisible()
  await expect(visible(page, /1\s690\s?kr/)).toBeVisible()
})
