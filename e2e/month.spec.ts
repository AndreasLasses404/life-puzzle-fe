import { expect, test, type Locator, type Page } from '@playwright/test'
import { household } from '../src/test/msw/fixtures'
import { mockApi } from './fixtures/mockApi'

/** The month screen renders a phone and a desktop layout; only one is visible. */
const visible = (page: Page, text: string | RegExp): Locator =>
  page.getByText(text).locator('visible=true').first()

test.beforeEach(async ({ page }) => {
  await mockApi(page)
})

test('lands on Home; its summary card opens the current month', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-15T12:00:00'))
  await page.goto('/')
  await expect(page).toHaveURL(`/hushall/${household.id}`)
  await expect(page.getByRole('heading', { level: 1, name: household.name })).toBeVisible()
  await page.getByRole('link', { name: /Alla behåller i december/ }).click()
  await expect(page).toHaveURL(`/hushall/${household.id}/ekonomi/manad/2026-12`)
})

test('quick add: a new expense appears and the transfer changes', async ({ page, isMobile }) => {
  await page.goto('/hushall/11111111-1111-4111-8111-111111111111/ekonomi/manad/2026-12')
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

test('the features sheet marks Ekonomi; the bottom bar reaches Inställningar', async ({ page }) => {
  await page.goto('/hushall/11111111-1111-4111-8111-111111111111/ekonomi/manad/2026-12')
  await page.getByRole('button', { name: 'Funktioner' }).click()
  const sheet = page.getByRole('dialog', { name: 'Funktioner' })
  await expect(sheet.getByRole('link', { name: /Ekonomi/ })).toHaveAttribute('aria-current', 'page')
  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()
  await page
    .getByRole('navigation', { name: 'Huvudmeny' })
    .getByRole('link', { name: 'Inställningar' })
    .click()
  await expect(page).toHaveURL('/hushall/11111111-1111-4111-8111-111111111111/installningar')
})
