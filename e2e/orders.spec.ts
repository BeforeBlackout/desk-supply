import { expect, test } from '@playwright/test';
import {
  addProduct,
  applyCoupon,
  applyFurn10,
  expectCustomer,
  expectIrelandCustomer,
  expectProcessing,
  fillEmail,
  openCheckout,
  orderSummary,
  placeKeyboard,
  placeOrder,
  shown,
} from './shopper';

test('place Laptop stand with FURN10', async ({ page }) => {
  await addProduct(page, 'Laptop stand');
  await openCheckout(page);
  await fillEmail(page, 'ada@example.com');
  await expectCustomer(page);
  await applyFurn10(page);
  const id = await placeOrder(page);

  await expect(page.getByRole('heading', { name: `Order #${id}` })).toBeVisible();
  await expect(shown(page, 'Placed')).toBeVisible();
  await expect(shown(page, 'Awaiting payment')).toBeVisible();
  await expect(shown(page, 'GB shopper')).toBeVisible();
  await expect(shown(page, 'ada@example.com')).toBeVisible();
  await expect(shown(page, 'United Kingdom')).toBeVisible();

  const summary = orderSummary(page);
  await expect(summary.getByText('Laptop stand', { exact: true })).toBeVisible();
  await expect(summary.getByText('Qty 1', { exact: true })).toBeVisible();
  await expect(summary.getByText('Subtotal', { exact: true })).toBeVisible();
  await expect(summary.getByText('£32.00', { exact: true })).toHaveCount(2);
  await expect(summary.getByText('Discount · FURN10', { exact: true })).toBeVisible();
  await expect(summary.getByText('−£3.20', { exact: true })).toBeVisible();
  await expect(summary.getByText('VAT (United Kingdom, 20%)', { exact: true })).toBeVisible();
  await expect(summary.getByText('£5.76', { exact: true })).toBeVisible();
  await expect(summary.getByText('Order total', { exact: true })).toBeVisible();
  await expect(summary.getByText('£34.56', { exact: true })).toBeVisible();

  await expect(page.getByRole('link', { name: 'Pay successfully' }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Simulate failure' }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Request full refund' }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cart (0)' })).toBeVisible();
});

test('place in euros for Ireland', async ({ page }) => {
  await addProduct(page, 'Compact keyboard');
  await openCheckout(page);
  await fillEmail(page, 'caoimhe@example.com');
  await expectIrelandCustomer(page);
  await applyCoupon(page, 'ELEC5', '5% off electronics');
  await placeOrder(page);

  await expect(shown(page, 'IE shopper')).toBeVisible();
  await expect(shown(page, 'caoimhe@example.com')).toBeVisible();
  await expect(shown(page, 'Ireland')).toBeVisible();
  const summary = orderSummary(page);
  await expect(summary.getByText('Compact keyboard', { exact: true })).toBeVisible();
  await expect(summary.getByText('€56.00', { exact: true })).toHaveCount(2);
  await expect(summary.getByText('Discount · ELEC5', { exact: true })).toBeVisible();
  await expect(summary.getByText('−€2.80', { exact: true })).toBeVisible();
  await expect(summary.getByText('VAT (Ireland, 23%)', { exact: true })).toBeVisible();
  await expect(summary.getByText('€12.24', { exact: true })).toBeVisible();
  await expect(summary.getByText('Order total', { exact: true })).toBeVisible();
  await expect(summary.getByText('€65.44', { exact: true })).toBeVisible();
});

test('place a product converted from euros', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Search products' }).fill('Charging cable');
  await expect(page.getByText('1 item', { exact: true })).toBeVisible();
  const card = page.getByRole('article').filter({
    has: page.getByRole('heading', { name: 'Charging cable', exact: true }),
  });
  await expect(card.getByText('Converted from EUR', { exact: true })).toBeVisible();
  await expect(card.getByText('£12.82', { exact: true })).toBeVisible();
  await card.getByRole('button', { name: '＋ Add' }).click();
  await expect(page.getByRole('button', { name: 'Cart (1)' })).toBeVisible();
  await openCheckout(page);
  await fillEmail(page, 'ada@example.com');
  await expectCustomer(page);
  await placeOrder(page);

  const summary = orderSummary(page);
  await expect(summary.getByText('Charging cable', { exact: true })).toBeVisible();
  await expect(summary.getByText('£12.82', { exact: true })).toHaveCount(2);
  await expect(summary.getByText('£0.00', { exact: true })).toBeVisible();
  await expect(summary.getByText('VAT (United Kingdom, 20%)', { exact: true })).toBeVisible();
  await expect(summary.getByText('£2.56', { exact: true })).toBeVisible();
  await expect(summary.getByText('£15.38', { exact: true })).toBeVisible();
});

test('pay now from the orders list', async ({ page }) => {
  const id = await placeKeyboard(page);
  await page.goto('/orders');
  await page.getByRole('textbox', { name: 'Search by order number' }).fill(id);
  const row = page.getByRole('link', { name: `Open order ${id}` }).filter({ visible: true });
  await expect(row.getByText('Placed', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(row.getByText('Awaiting payment', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(row.getByRole('link', { name: 'Pay now' })).toBeVisible();
  await row.getByRole('link', { name: 'Pay now' }).click();

  await expectProcessing(page, id, 'success');
  await expect(shown(page, 'Confirmed')).toBeVisible();
  await expect(shown(page, 'Paid')).toBeVisible();
});
