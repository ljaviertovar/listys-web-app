// Protects: the sign-in journey when a session ends while a protected page is open.
import { expect, test } from '@playwright/test'
import { createTestClient, createTestUser } from '../helpers'

test('redirects an open protected page when another tab signs out', async ({ context, page }) => {
  test.setTimeout(120_000)
  const { email, password, userId } = await createTestUser()
  const destination = '/settings/account?source=account-menu'
  const signIn = `/auth/signin?${new URLSearchParams({ next: destination })}`

  try {
    await page.goto(destination)
    await expect(page).toHaveURL(signIn)

    const form = page.getByTestId('auth-form')
    await form.locator('input[name="email"]').fill(email)
    await form.locator('input[name="password"]').fill(password)
    await form.locator('button[type="submit"]').click()
    await expect(page).toHaveURL(destination, { timeout: 30_000 })

    const otherTab = await context.newPage()
    await otherTab.goto('/settings/account')
    await otherTab.getByTestId('user-nav-trigger').click()
    await otherTab.getByTestId('user-nav-sign-out').click()

    await expect(page).toHaveURL(signIn)
    await expect(page.getByTestId('auth-form')).toBeVisible()
  } finally {
    const { error } = await createTestClient().auth.admin.deleteUser(userId)
    if (error) throw new Error('Could not remove the isolated test user')
  }
})
