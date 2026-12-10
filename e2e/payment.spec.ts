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
  const unexpected: string[] = [];
  page.on('pageerror', (error) => unexpected.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('503 (Service Unavailable)')) {
      unexpected.push(message.text());
    }
  });
  const id = await placeKeyboard(page);
  await page.getByRole('link', { name: 'Pay successfully' }).click();
  await expectProcessing(page, id, 'success');
  await expect(page.getByRole('button', { name: 'Request full refund' })).toBeVisible();

  const trigger = page.getByRole('button', { name: 'Request full refund' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Request a full refund?' });
  const keep = dialog.getByRole('button', { name: 'Keep order' });
  const confirm = dialog.getByRole('button', { name: 'Request full refund' });
  await expect(dialog).toBeVisible();
  await expect(keep).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(confirm).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(keep).toBeFocused();
  await expect(page.locator('dialog:modal')).toHaveCount(1);
  await page.getByRole('link', { name: 'Back to orders' }).focus();
  await expect(keep).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(keep).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(confirm).toBeFocused();
  await page.route(`**/orders/${id}`, async (route) => {
    if (route.request().method() === 'POST') {
      await route.fulfill({ status: 503, body: 'Refund service unavailable' });
    } else {
      await route.continue();
    }
  });
  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('alert')).toHaveText('The refund result could not be confirmed.');
  await expect(dialog).toBeVisible();
  await page.unroute(`**/orders/${id}`);
  await confirm.click();
  await expect(dialog).toHaveCount(0);

  await expect(shown(page, 'Refunded')).toHaveCount(2);
  await expect(page.getByRole('heading', { name: 'Refund completed' })).toBeVisible();
  await expect(page.getByRole('heading', { name: `Order #${id}` })).toBeFocused();
  await expect(page.getByRole('link', { name: 'Pay successfully' }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Simulate failure' }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Request full refund' }).filter({ visible: true })).toHaveCount(0);
  const summary = orderSummary(page);
  await expect(summary.getByText('Order total', { exact: true })).toBeVisible();
  await expect(summary.getByText('£57.60', { exact: true })).toBeVisible();
  expect(unexpected).toEqual([]);
});
