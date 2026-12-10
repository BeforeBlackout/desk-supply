import { expect, test } from '@playwright/test';
import { expectProcessing, orderSummary, placeKeyboard, shown } from './shopper';

test('pay successfully', async ({ page }) => {
  const id = await placeKeyboard(page);
  const summary = orderSummary(page);
  await expect(shown(page, 'Placed')).toBeVisible();
  await expect(shown(page, 'Awaiting payment')).toBeVisible();
  await expect(summary.getByText('Compact keyboard', { exact: true })).toBeVisible();
  await expect(summary.getByText('£48.00', { exact: true })).toHaveCount(2);
  await expect(summary.getByText('£0.00', { exact: true })).toBeVisible();
  await expect(summary.getByText('£9.60', { exact: true })).toBeVisible();
  await expect(summary.getByText('Order total', { exact: true })).toBeVisible();
  await expect(summary.getByText('£57.60', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Pay successfully' }).click();
  await expectProcessing(page, id, 'success');

  await expect(shown(page, 'Confirmed')).toBeVisible();
  await expect(shown(page, 'Paid')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Order confirmed' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Request full refund' }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Pay successfully' }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Simulate failure' }).filter({ visible: true })).toHaveCount(0);
});

test('pay failure then retry', async ({ page }) => {
  const id = await placeKeyboard(page);
  await page.getByRole('link', { name: 'Simulate failure' }).click();
  await expectProcessing(page, id, 'failure');

  await expect(page).toHaveURL(new RegExp(`/orders/${id}$`));
  await expect(shown(page, 'Placed')).toBeVisible();
  await expect(shown(page, 'Failed')).toBeVisible();
  await expect(shown(page, 'Payment unsuccessful')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Pay successfully' }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Simulate failure' }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cart (0)' })).toBeVisible();

  await page.getByRole('link', { name: 'Pay successfully' }).click();
  await expectProcessing(page, id, 'success');

  await expect(shown(page, 'Confirmed')).toBeVisible();
  await expect(shown(page, 'Paid')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Request full refund' }).filter({ visible: true })).toBeVisible();
  await expect(shown(page, 'Payment unsuccessful')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Pay successfully' }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Simulate failure' }).filter({ visible: true })).toHaveCount(0);
});

test('refund a paid order', async ({ page }) => {
  const id = await placeKeyboard(page);
  await page.getByRole('link', { name: 'Pay successfully' }).click();
  await expectProcessing(page, id, 'success');
  await expect(page.getByRole('button', { name: 'Request full refund' })).toBeVisible();

  await page.getByRole('button', { name: 'Request full refund' }).click();
  const dialog = page.getByRole('dialog', { name: 'Request a full refund?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Request full refund' }).click();
  await expect(dialog).toHaveCount(0);

  await expect(shown(page, 'Refunded')).toHaveCount(2);
  await expect(page.getByRole('heading', { name: 'Refund completed' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Pay successfully' }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Simulate failure' }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Request full refund' }).filter({ visible: true })).toHaveCount(0);
  const summary = orderSummary(page);
  await expect(summary.getByText('Order total', { exact: true })).toBeVisible();
  await expect(summary.getByText('£57.60', { exact: true })).toBeVisible();
});
