import { expect, test } from '@playwright/test';

test('shop, checkout, and an order page load', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Everyday desk essentials/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Add/i }).first()).toBeVisible();

  await page.goto('/checkout');
  await expect(page.getByRole('heading', { name: /Checkout/i })).toBeVisible();
  await expect(page.getByLabel(/email/i)).toBeVisible();

  await page.goto('/orders');
  await expect(page.getByRole('heading', { name: /Orders/i })).toBeVisible();
  const orderRow = page
    .getByRole('article', { name: /Order / })
    .filter({ visible: true })
    .filter({ has: page.getByTitle('Compact keyboard') })
    .last();
  await expect(orderRow).toBeVisible();
  await orderRow.getByRole('link', { name: /Open order / }).click();
  await expect(page.getByRole('heading', { name: /Order #/i })).toBeVisible();
  await expect(page.getByText('Compact keyboard', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Placed', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Awaiting payment', { exact: true }).filter({ visible: true })).toBeVisible();
});
