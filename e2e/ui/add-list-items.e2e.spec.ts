// Protects: adding consecutive items from an initially empty list without restarting the flow.
import { test, expect } from '@playwright/test'
import { createBaseList, createGroup, createTestClient, createTestUser } from '../helpers'

test('keeps the add item sheet open after the first item and subsequent saves', async ({ page }) => {
  const user = await createTestUser()
  try {
    const group = await createGroup(user.userId)
    const list = await createBaseList(user.userId, group.id)
    const destination = `/base-lists/${list.id}/edit`
    await page.goto(`/auth/signin?${new URLSearchParams({ next: destination })}`)
    await page.locator('input[name="email"]').fill(user.email)
    await page.locator('input[name="password"]').fill(user.password)
    await page.getByRole('button', { name: 'Sign In with Email' }).click()
    await expect(page).toHaveURL(new RegExp(`${destination}$`))
    await page.getByTestId('base-list-empty-state').getByTestId('add-item-button-base-list').click()

    const sheet = page.getByTestId('add-item-sheet')
    const name = sheet.getByRole('textbox', { name: 'Item Name' })
    for (const item of ['Oats', 'Milk']) {
      await name.fill(item)
      await sheet.getByRole('button', { name: 'Add Item', exact: true }).click()
      await expect(name).toHaveValue('')
    }
    await sheet.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(sheet).toBeHidden()
    const items = page.getByTestId('base-list-items-card')
    await expect(items.getByText('Oats', { exact: true })).toBeVisible()
    await expect(items.getByText('Milk', { exact: true })).toBeVisible()
  } finally {
    await createTestClient().auth.admin.deleteUser(user.userId)
  }
})
