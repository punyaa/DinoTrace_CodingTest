import { expect, test, type Locator, type Page } from '@playwright/test'

const prompt = 'A paper boat drifting down a slow river at dusk'

async function expectNoHorizontalOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: window.innerWidth,
  }))

  expect(dimensions.documentWidth).toBeLessThanOrEqual(dimensions.viewportWidth)
}

async function expectNamedControls(controls: Locator) {
  const count = await controls.count()
  expect(count).toBeGreaterThan(0)

  for (let index = 0; index < count; index += 1) {
    await expect(controls.nth(index)).toHaveAccessibleName(/\S/)
  }
}

test('the form and request states fit a 390px viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expectNoHorizontalOverflow(page)

  const requestId = '33333333-3333-4333-8333-333333333333'
  let status: 'queued' | 'succeeded' = 'queued'

  await page.route(`**/api/generations/${requestId}`, async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        id: requestId,
        status,
        prompt,
        modelId: 'model-b',
        durationSeconds: 5,
        resultUrl: status === 'succeeded' ? '/samples/sample.mp4' : null,
        errorMessage: null,
        createdAt: new Date(0).toISOString(),
        completedAt: status === 'succeeded' ? new Date(1000).toISOString() : null,
      }),
    })
  })

  await page.goto(`/requests/${requestId}`)
  await expect(page.getByText('Queued', { exact: true })).toBeVisible()
  await expectNoHorizontalOverflow(page)

  status = 'succeeded'
  await expect(page.getByText('Ready', { exact: true })).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('every form, review and status control has an accessible name', async ({ page }) => {
  const interactiveControls = page.locator('input, textarea, select, button, a[href]')

  await page.goto('/')
  await expectNamedControls(interactiveControls)

  await page.getByLabel('Scene prompt').fill(prompt)
  await page.getByLabel('Model').selectOption('model-b')
  await page.getByLabel('Duration').selectOption('5')
  await page.getByRole('button', { name: 'Review request' }).click()
  await expectNamedControls(interactiveControls)

  await page.getByRole('button', { name: 'Generate video' }).click()
  await expect(page).toHaveURL(/\/requests\/[0-9a-f-]{36}$/)
  await expect(page.getByText('Ready', { exact: true })).toBeVisible()
  await expectNamedControls(interactiveControls)
})

test('a request can be reviewed and submitted with the keyboard alone', async ({ page }) => {
  await page.goto('/')

  const workspace = page.getByRole('combobox', { name: 'Switch workspace' })
  const scenePrompt = page.getByRole('textbox', { name: 'Scene prompt' })
  const model = page.getByRole('combobox', { name: 'Model' })
  const duration = page.getByRole('combobox', { name: 'Duration' })
  const reviewButton = page.getByRole('button', { name: 'Review request' })

  await page.keyboard.press('Tab')
  await expect(workspace).toBeFocused()

  await page.keyboard.press('Tab')
  await expect(scenePrompt).toBeFocused()
  await page.keyboard.type(prompt)

  await page.keyboard.press('Tab')
  await expect(model).toBeFocused()
  await page.keyboard.press('m')
  await expect(model).toHaveValue('model-a')

  await page.keyboard.press('Tab')
  await expect(duration).toBeFocused()
  await page.keyboard.press('4')
  await expect(duration).toHaveValue('4')

  await page.keyboard.press('Tab')
  await expect(reviewButton).toBeFocused()
  await page.keyboard.press('Enter')

  const reviewHeading = page.getByRole('heading', { name: 'Confirm this request' })
  await expect(reviewHeading).toBeFocused()

  await page.keyboard.press('Tab')
  const generateButton = page.getByRole('button', { name: 'Generate video' })
  await expect(generateButton).toBeFocused()
  await page.keyboard.press('Enter')

  await expect(page).toHaveURL(/\/requests\/[0-9a-f-]{36}$/)
  await expect(page.getByText('Ready', { exact: true })).toBeVisible()
})
