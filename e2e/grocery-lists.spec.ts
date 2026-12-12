import { expect, test } from '@playwright/test'
import {
  groceryItemBread,
  groceryItemMilk,
  groceryListIca,
  groceryListIcaDetail,
  household,
} from '../src/test/msw/fixtures'
import { mockApi } from './fixtures/mockApi'

test.beforeEach(async ({ page }) => {
  await mockApi(page)
})

test('create a list, add, tick and clear items', async ({ page }) => {
  await page.goto(`/hushall/${household.id}/ekonomi/manad/2026-12`)
  await page.getByRole('button', { name: 'Funktioner' }).click()
  await page
    .getByRole('dialog', { name: 'Funktioner' })
    .getByRole('link', { name: /Inköpslista/ })
    .click()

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
    page.getByRole('list', { name: 'Utan kategori' }).getByRole('checkbox', { name: 'Mjölk' }),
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

test('drag an item into another category with the pointer', async ({ page }) => {
  const item = (id: number, name: string, category: string, position: number) => ({
    ...groceryItemMilk,
    id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(id).padStart(12, '0')}`,
    name,
    category,
    position,
    quantity: null,
  })
  await mockApi(page, {
    groceryLists: [
      {
        ...groceryListIcaDetail,
        categories: ['Frukt & grönt', 'Mejeri'].map((name, position) => ({
          id: `cccccccc-cccc-4ccc-8ccc-00000000000${position + 1}`,
          groceryListId: groceryListIca.id,
          name,
          position,
        })),
        items: [
          item(1, 'Mjölk', 'Mejeri', 0),
          item(2, 'Ost', 'Mejeri', 1),
          item(3, 'Gurka', 'Frukt & grönt', 0),
          item(4, 'Äpple', 'Frukt & grönt', 1),
        ],
      },
    ],
  })
  await page.goto(`/hushall/${household.id}/inkopslistor/${groceryListIca.id}`)
  const names = (list: string) =>
    page
      .getByRole('list', { name: list })
      .getByRole('checkbox')
      .evaluateAll((boxes) => boxes.map((box) => box.getAttribute('aria-label')))
  await expect(page.getByRole('checkbox', { name: 'Mjölk' })).toBeVisible()

  const handle = page.getByRole('button', { name: 'Flytta Mjölk' })
  const grab = (await handle.boundingBox())!
  await page.mouse.move(grab.x + grab.width / 2, grab.y + grab.height / 2)
  await page.mouse.down()
  // The add form steps aside while dragging.
  await expect(page.getByLabel('Vara')).toBeHidden()

  // Over the heading of Frukt & grönt: the category is highlighted and offers a drop zone.
  const heading = (await page.getByRole('heading', { name: 'Frukt & grönt' }).boundingBox())!
  await page.mouse.move(heading.x + 40, heading.y + heading.height / 2, { steps: 5 })
  await expect(page.getByText('Släpp här')).toBeVisible()
  await expect(page.locator('[data-drag-ghost]')).toContainText('Mjölk')
  await expect(page.locator('[data-drag-ghost]')).toContainText('→ Frukt & grönt')

  // Over the lower half of Gurka: a line shows between Gurka and Äpple.
  const gurka = (await page.getByRole('checkbox', { name: 'Gurka' }).boundingBox())!
  await page.mouse.move(gurka.x + 100, gurka.y + gurka.height + 12, { steps: 5 })
  await expect(page.locator('[data-drop-line]')).toHaveCount(1)
  await expect(page.getByText('Släpp här')).toBeHidden()

  await page.mouse.up()
  await expect.poll(() => names('Frukt & grönt')).toEqual(['Gurka', 'Mjölk', 'Äpple'])
  await expect.poll(() => names('Mejeri')).toEqual(['Ost'])
  await expect(page.getByLabel('Vara')).toBeVisible()
  await expect(page.locator('[data-drag-ghost]')).toHaveCount(0)

  // The server kept it: a reload shows the new order.
  await page.reload()
  await expect.poll(() => names('Frukt & grönt')).toEqual(['Gurka', 'Mjölk', 'Äpple'])
})

test('Escape cancels a pointer drag without changes', async ({ page }) => {
  await mockApi(page, {
    groceryLists: [
      {
        ...groceryListIcaDetail,
        categories: [
          {
            id: 'cccccccc-cccc-4ccc-8ccc-000000000001',
            groceryListId: groceryListIca.id,
            name: 'Mejeri',
            position: 0,
          },
        ],
        items: [
          { ...groceryItemMilk, category: 'Mejeri', position: 0 },
          { ...groceryItemBread, isChecked: false, category: 'Mejeri', position: 1 },
        ],
      },
    ],
  })
  await page.goto(`/hushall/${household.id}/inkopslistor/${groceryListIca.id}`)
  const handle = page.getByRole('button', { name: 'Flytta Mjölk' })
  const grab = (await handle.boundingBox())!
  await page.mouse.move(grab.x + grab.width / 2, grab.y + grab.height / 2)
  await page.mouse.down()
  await page.mouse.move(grab.x + 20, grab.y + 120, { steps: 5 })
  await expect(page.locator('[data-drag-ghost]')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-drag-ghost]')).toHaveCount(0)
  await expect(page.getByLabel('Vara')).toBeVisible()
  await page.mouse.up()
  await expect(
    page.getByRole('list', { name: 'Mejeri' }).getByRole('checkbox').first(),
  ).toHaveAccessibleName('Mjölk')
})

test('dragging near the bottom edge scrolls the list', async ({ page }) => {
  await mockApi(page, {
    groceryLists: [
      {
        ...groceryListIcaDetail,
        categories: [
          {
            id: 'cccccccc-cccc-4ccc-8ccc-000000000001',
            groceryListId: groceryListIca.id,
            name: 'Mejeri',
            position: 0,
          },
        ],
        items: Array.from({ length: 30 }, (_, i) => ({
          ...groceryItemMilk,
          id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(i + 1).padStart(12, '0')}`,
          name: `Vara ${i + 1}`,
          category: 'Mejeri',
          position: i,
          quantity: null,
        })),
      },
    ],
  })
  await page.goto(`/hushall/${household.id}/inkopslistor/${groceryListIca.id}`)
  const grab = (await page
    .getByRole('button', { name: 'Flytta Vara 1', exact: true })
    .boundingBox())!
  await page.mouse.move(grab.x + grab.width / 2, grab.y + grab.height / 2)
  await page.mouse.down()
  const height = page.viewportSize()!.height
  await page.mouse.move(grab.x + 10, height - 12, { steps: 5 })
  await expect.poll(() => page.evaluate<number>('window.scrollY')).toBeGreaterThan(50)
  await page.keyboard.press('Escape')
  await page.mouse.up()
})
