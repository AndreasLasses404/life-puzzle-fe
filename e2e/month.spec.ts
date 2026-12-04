import { expect, test, type Locator, type Page } from '@playwright/test'
import { household } from '../src/test/msw/fixtures'
import { mockApi } from './fixtures/mockApi'

/** The month screen renders a phone and a desktop layout; only one is visible. */
const visible = (page: Page, text: string | RegExp): Locator =>
  page.getByText(text).locator('visible=true').first()

test.beforeEach(async ({ page }) => {
  await mockApi(page)
})

test('lands on the current month of the household', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-15T12:00:00'))
  await page.goto('/')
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

test('phone: the burger menu shows the Ekonomi section and closes on navigation', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The burger menu is the phone navigation')
  await page.goto('/hushall/11111111-1111-4111-8111-111111111111/ekonomi/manad/2026-12')
  await page.getByRole('button', { name: 'Öppna meny' }).click()
  const drawer = page.getByRole('dialog', { name: 'Meny' })
  await expect(drawer.getByRole('link', { name: 'Ekonomi' })).toHaveAttribute(
    'aria-current',
    'true',
  )
  await expect(drawer.getByRole('link', { name: 'December 2026' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await drawer.getByRole('link', { name: 'Inställningar' }).click()
  await expect(page).toHaveURL('/hushall/11111111-1111-4111-8111-111111111111/installningar')
  await expect(drawer).toBeHidden()
})

test('desktop: the sidebar nests the months under Ekonomi', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The sidebar is the desktop navigation')
  await page.goto('/hushall/11111111-1111-4111-8111-111111111111/ekonomi/manad/2026-12')
  const nav = page.getByRole('navigation', { name: 'Hushåll' })
  await expect(nav.getByRole('link', { name: 'December 2026' })).toBeVisible()
})
