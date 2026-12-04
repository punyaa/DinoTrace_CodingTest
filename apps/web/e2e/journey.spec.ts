import { expect, test, type Page } from '@playwright/test'

const prompt = 'A paper boat drifting down a slow river at dusk'

async function reviewRequest(page: Page, requestPrompt = prompt) {
  await page.goto('/')
  await page.getByLabel('Scene prompt').fill(requestPrompt)
  await page.getByLabel('Model').selectOption('model-b')
  await page.getByLabel('Duration').selectOption('5')
  await page.getByRole('button', { name: 'Review request' }).click()
  await expect(page.getByRole('heading', { name: 'Confirm this request' })).toBeVisible()
}

async function submitRequest(page: Page, requestPrompt = prompt) {
  await reviewRequest(page, requestPrompt)
  await page.getByRole('button', { name: 'Generate video' }).click()
  await expect(page).toHaveURL(/\/requests\/[0-9a-f-]{36}$/)
}

test('an incomplete request stays on the form and shows validation errors', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Review request' }).click()

  await expect(page.getByText('Enter a prompt.')).toBeVisible()
  await expect(page.getByText('Choose a model.')).toBeVisible()
  await expect(page).toHaveURL('/')
})

test('a reviewed request reaches a successful video result', async ({ page }) => {
  await reviewRequest(page)
  await expect(page.locator('.reviewPanel').getByText(prompt, { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Generate video' }).click()
  await expect(page).toHaveURL(/\/requests\/[0-9a-f-]{36}$/)
  await expect(page.getByText('Ready', { exact: true })).toBeVisible()

  const video = page.locator('video')
  await expect(video).toBeVisible()
  await expect(video).toHaveAttribute('src', '/samples/sample.mp4')
})

test('a deterministic provider failure is shown clearly', async ({ page }) => {
  await submitRequest(page, 'fail: show the failure path')

  await expect(page.getByText('Failed', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Generation failed' })).toBeVisible()
  await expect(page.getByText(/provider could not generate/i)).toBeVisible()
})

test('a request is hidden after switching to the other workspace', async ({ page }) => {
  await submitRequest(page)
  await page.evaluate(() => window.localStorage.setItem('active-workspace', 'b'))
  await page.reload()

  await expect(page.getByRole('heading', { name: 'Request not found' })).toBeVisible()
})
