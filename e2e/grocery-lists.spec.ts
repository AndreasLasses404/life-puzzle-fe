import { expect, test } from '@playwright/test'
import { household } from '../src/test/msw/fixtures'
import { mockApi } from './fixtures/mockApi'

test.beforeEach(async ({ page }) => {
  await mockApi(page)
})

test('create a list, add, tick and clear items', async ({ page, isMobile }) => {
  await page.goto(`/hushall/${household.id}/ekonomi/manad/2026-12`)
  if (isMobile) {
    await page.getByRole('button', { name: 'Öppna meny' }).click()
    await page
      .getByRole('dialog', { name: 'Meny' })
      .getByRole('link', { name: 'Inköpslista' })
      .click()
  } else {
    await page
      .getByRole('navigation', { name: 'Hushåll' })
      .getByRole('link', { name: 'Inköpslista' })
      .click()
  }

  await expect(page.getByRole('heading', { name: 'Inga inköpslistor än' })).toBeVisible()
  await page.getByRole('link', { name: 'Skapa lista' }).click()
  const sheet = page.getByRole('dialog', { name: 'Ny lista' })
  await sheet.getByLabel('Namn').fill('ICA')
  await sheet.getByRole('button', { name: 'Spara' }).click()
  await expect(page).toHaveURL(new RegExp(`/hushall/${household.id}/inkopslistor/[0-9a-f-]+$`))
  await expect(page.getByRole('heading', { level: 1, name: 'ICA' })).toBeVisible()

  const name = page.getByLabel('Vara')
  await name.fill('Mjölk')
  await page.getByLabel('Mängd').fill('2 l')
  await name.press('Enter')
  await expect(
    page.getByRole('list', { name: 'Att köpa' }).getByRole('checkbox', { name: 'Mjölk' }),
  ).toBeVisible()
  await expect(name).toBeFocused()
  await name.fill('Ägg')
  await name.press('Enter')
  await expect(page.getByRole('checkbox', { name: 'Ägg' })).toBeVisible()

  await page.getByRole('checkbox', { name: 'Mjölk' }).click()
  await expect(page.getByRole('heading', { name: 'Avbockat (1)' })).toBeVisible()
  await expect(
    page.getByRole('list', { name: 'Avbockat' }).getByRole('checkbox', { name: 'Mjölk' }),
  ).toBeChecked()

  await page.getByRole('button', { name: 'Rensa' }).click()
  await expect(page.getByRole('checkbox', { name: 'Mjölk' })).toHaveCount(0)
  await expect(page.getByRole('checkbox', { name: 'Ägg' })).toBeVisible()
})
