import { expect, test, type Locator } from '@playwright/test'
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

/** Waits until the layout around a locator has stopped sliding (the drag animations take ~180 ms). */
async function settled(locator: Locator) {
  let last = Number.NaN
  await expect
    .poll(
      async () => {
        const y = (await locator.boundingBox())?.y ?? Number.NaN
        const same = y === last
        last = y
        return same
      },
      { intervals: [120] },
    )
    .toBe(true)
}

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
  await sheet.getByRole('button', { name: 'Skapa lista' }).click()
  await expect(page).toHaveURL(new RegExp(`/hushall/${household.id}/inkopslistor/[0-9a-f-]+$`))
  await expect(page.getByRole('heading', { level: 1, name: 'ICA' })).toBeVisible()

  // Items are added inside a category.
  await page.getByRole('textbox', { name: 'Ny kategori' }).fill('Mejeri')
  await page.getByRole('button', { name: 'Kategori' }).click()
  const name = page.getByRole('textbox', { name: 'Lägg till vara i Mejeri' })
  await name.fill('Mjölk')
  await name.press('Enter')
  await expect(
    page.getByRole('list', { name: 'Mejeri' }).getByRole('checkbox', { name: 'Mjölk' }),
  ).toBeVisible()
  await expect(name).toBeFocused()
  await name.fill('Ägg')
  await name.press('Enter')
  await expect(page.getByRole('checkbox', { name: 'Ägg' })).toBeVisible()

  await page.getByRole('checkbox', { name: 'Mjölk' }).click()
  // The ticked item stays in its category.
  await expect(
    page.getByRole('list', { name: 'Mejeri' }).getByRole('checkbox', { name: 'Mjölk' }),
  ).toBeChecked()
  await expect(page.getByRole('heading', { name: /Avbockat/ })).toHaveCount(0)

  await page.getByRole('button', { name: 'Rensa avbockade' }).click()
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
  // The add forms stay where they are while dragging.
  await expect(page.getByRole('textbox', { name: 'Lägg till vara i Mejeri' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Lägg till vara i Frukt & grönt' })).toBeVisible()

  // The picked-up row stays in place and full height, dimmed, with no gap open, until the target
  // moves away from its own place.
  const milkRow = page.locator('li[data-row="aaaaaaaa-aaaa-4aaa-8aaa-000000000001"]')
  await expect(milkRow).toHaveClass(/opacity-40/)
  await expect(page.locator('[data-drop-placeholder]')).toHaveCount(0)
  expect((await milkRow.boundingBox())!.height).toBeGreaterThan(1)

  // Over the heading of Frukt & grönt: the category is highlighted and a placeholder opens in it,
  // in the first place.
  const fruit = page.locator('section[data-catzone="Frukt & grönt"]')
  const placeholder = page.locator('[data-drop-placeholder="item"]')
  const heading = (await page.getByRole('heading', { name: 'Frukt & grönt' }).boundingBox())!
  await page.mouse.move(heading.x + 40, heading.y + heading.height / 2, { steps: 5 })
  // The row now collapses out of its place.
  await expect.poll(async () => (await milkRow.boundingBox())?.height ?? Number.NaN).toBeLessThan(1)
  await expect(fruit.locator('[data-drop-placeholder]')).toHaveCount(1)
  await expect(fruit.locator('[data-drop-placeholder]')).toBeVisible()
  await expect(placeholder).toHaveCount(1)
  await expect(page.locator('[data-drag-ghost]')).toContainText('Mjölk')
  await expect(page.locator('[data-drag-ghost]')).toContainText('→ Frukt & grönt')
  await settled(page.getByRole('checkbox', { name: 'Gurka' }))
  expect((await placeholder.boundingBox())!.y).toBeLessThan(
    (await page.getByRole('checkbox', { name: 'Gurka' }).boundingBox())!.y,
  )

  // Over the lower half of Gurka: the placeholder is between Gurka and Äpple.
  const gurka = (await page.getByRole('checkbox', { name: 'Gurka' }).boundingBox())!
  await page.mouse.move(gurka.x + 100, gurka.y + gurka.height + 12, { steps: 5 })
  await expect(placeholder).toHaveCount(1)
  await settled(page.getByRole('checkbox', { name: 'Äpple' }))
  const between = (await placeholder.boundingBox())!
  expect(between.y).toBeGreaterThan(
    (await page.getByRole('checkbox', { name: 'Gurka' }).boundingBox())!.y,
  )
  expect(between.y).toBeLessThan(
    (await page.getByRole('checkbox', { name: 'Äpple' }).boundingBox())!.y,
  )

  await page.mouse.up()
  await expect.poll(() => names('Frukt & grönt')).toEqual(['Gurka', 'Mjölk', 'Äpple'])
  await expect.poll(() => names('Mejeri')).toEqual(['Ost'])
  await expect(page.getByRole('textbox', { name: /^Lägg till vara i / }).first()).toBeVisible()
  await expect(page.locator('[data-drag-ghost]')).toHaveCount(0)
  await expect(placeholder).toHaveCount(0)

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
  await expect(page.getByRole('textbox', { name: /^Lägg till vara i / }).first()).toBeVisible()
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

test('drag a category above another one with the pointer', async ({ page }) => {
  const category = (name: string, position: number) => ({
    id: `cccccccc-cccc-4ccc-8ccc-00000000000${position + 1}`,
    groceryListId: groceryListIca.id,
    name,
    position,
  })
  await mockApi(page, {
    groceryLists: [
      {
        ...groceryListIcaDetail,
        categories: [category('Frukt & grönt', 0), category('Mejeri', 1), category('Fryst', 2)],
        items: [
          {
            ...groceryItemMilk,
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',
            name: 'Mjölk',
            category: 'Mejeri',
            position: 0,
            quantity: null,
          },
          {
            ...groceryItemMilk,
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000002',
            name: 'Gurka',
            category: 'Frukt & grönt',
            position: 0,
            quantity: null,
          },
        ],
      },
    ],
  })
  await page.goto(`/hushall/${household.id}/inkopslistor/${groceryListIca.id}`)
  const order = () => page.getByRole('heading', { level: 2 }).allTextContents()
  await expect.poll(order).toEqual(['Frukt & grönt', 'Mejeri', 'Fryst'])
  // Utan kategori has no handle.
  await expect(page.getByRole('button', { name: /^Flytta kategorin / })).toHaveCount(3)

  const handle = page.getByRole('button', { name: 'Flytta kategorin Fryst' })
  const grab = (await handle.boundingBox())!
  await page.mouse.move(grab.x + grab.width / 2, grab.y + grab.height / 2)
  await page.mouse.down()
  // The add forms stay where they are while dragging, and the ghost shows the category.
  await expect(page.getByRole('textbox', { name: 'Lägg till vara i Fryst' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Lägg till vara i Mejeri' })).toBeVisible()
  await expect(page.locator('[data-drag-ghost]')).toContainText('Fryst')
  const fruit = page.locator('section[data-catzone="Frukt & grönt"]')
  await settled(fruit)

  // Over the upper half of Frukt & grönt: a placeholder opens between the category sections.
  const top = (await fruit.boundingBox())!
  await page.mouse.move(top.x + 60, top.y + 10, { steps: 8 })
  await expect(page.locator('[data-drop-placeholder="category"]')).toHaveCount(1)
  await expect(page.locator('[data-drop-placeholder="category"]')).toBeVisible()
  await expect(page.locator('[data-drop-placeholder="item"]')).toHaveCount(0)
  await settled(fruit)
  const gap = (await page.locator('[data-drop-placeholder="category"]').boundingBox())!
  expect(gap.y).toBeLessThan((await fruit.boundingBox())!.y)

  await page.mouse.up()
  await expect.poll(order).toEqual(['Fryst', 'Frukt & grönt', 'Mejeri'])
  await expect(page.locator('[data-drag-ghost]')).toHaveCount(0)
  await expect(page.locator('[data-drop-placeholder]')).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'Lägg till vara i Fryst' })).toBeVisible()

  // The server kept it: a reload shows the new order.
  await page.reload()
  await expect.poll(order).toEqual(['Fryst', 'Frukt & grönt', 'Mejeri'])
})

test('starting a drag does not move the grabbed handle', async ({ page }) => {
  const category = (name: string, position: number) => ({
    id: `cccccccc-cccc-4ccc-8ccc-00000000000${position + 1}`,
    groceryListId: groceryListIca.id,
    name,
    position,
  })
  const item = (id: number, name: string, categoryName: string) => ({
    ...groceryItemMilk,
    id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(id).padStart(12, '0')}`,
    name,
    category: categoryName,
    position: 0,
    quantity: null,
  })
  await mockApi(page, {
    groceryLists: [
      {
        ...groceryListIcaDetail,
        // An empty category sits above the ones we grab from.
        categories: [
          category('Frukt & grönt', 0),
          category('Tomt', 1),
          category('Mejeri', 2),
          category('Fryst', 3),
        ],
        items: [item(1, 'Gurka', 'Frukt & grönt'), item(2, 'Mjölk', 'Mejeri')],
      },
    ],
  })
  await page.goto(`/hushall/${household.id}/inkopslistor/${groceryListIca.id}`)
  await expect(page.getByRole('checkbox', { name: 'Mjölk' })).toBeVisible()
  const hint = page.getByText('Lägg till varor inom en kategori · dra ⠿ för att flytta en vara')

  // An item handle: nothing above the grabbed row may move.
  const itemHandle = page.getByRole('button', { name: 'Flytta Mjölk' })
  const itemBefore = (await itemHandle.boundingBox())!
  await page.mouse.move(itemBefore.x + itemBefore.width / 2, itemBefore.y + itemBefore.height / 2)
  await page.mouse.down()
  await expect(page.locator('[data-drag-ghost]')).toBeVisible()
  await settled(itemHandle)
  expect(Math.abs((await itemHandle.boundingBox())!.y - itemBefore.y)).toBeLessThanOrEqual(1)
  await expect(hint).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Ny kategori' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: /^Lägg till vara i / })).toHaveCount(4)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(page.locator('[data-drag-ghost]')).toHaveCount(0)

  // A category handle, below other categories.
  const catHandle = page.getByRole('button', { name: 'Flytta kategorin Fryst' })
  await settled(catHandle)
  const catBefore = (await catHandle.boundingBox())!
  await page.mouse.move(catBefore.x + catBefore.width / 2, catBefore.y + catBefore.height / 2)
  await page.mouse.down()
  await expect(page.locator('[data-drag-ghost]')).toBeVisible()
  await settled(catHandle)
  expect(Math.abs((await catHandle.boundingBox())!.y - catBefore.y)).toBeLessThanOrEqual(1)
  await expect(hint).toBeVisible()
  await expect(page.getByRole('textbox', { name: /^Lägg till vara i / })).toHaveCount(4)
  await page.keyboard.press('Escape')
  await page.mouse.up()
})
