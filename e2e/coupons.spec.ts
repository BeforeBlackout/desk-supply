import { expect, test } from '@playwright/test';
import {
  addProduct,
  applyCoupon,
  applyFurn10,
  expectCustomer,
  fillEmail,
  openCheckout,
  orderSummary,
  placeOrder,
  rejectCoupon,
  shown,
} from './shopper';

test('place with a second coupon', async ({ page }) => {
  await addProduct(page, 'Laptop stand');
  await openCheckout(page);
  await fillEmail(page, 'ada@example.com');
  await expectCustomer(page);
  await applyFurn10(page);
  await applyCoupon(page, 'ALL15', '15% off every item');
  await expect(shown(page, '−£7.52')).toBeVisible();
  await placeOrder(page);

  const summary = orderSummary(page);
  await expect(summary.getByText('Laptop stand', { exact: true })).toBeVisible();
  await expect(summary.getByText('Discount · FURN10, ALL15', { exact: true })).toBeVisible();
  await expect(summary.getByText('−£7.52', { exact: true })).toBeVisible();
  await expect(summary.getByText('VAT (United Kingdom, 20%)', { exact: true })).toBeVisible();
  await expect(summary.getByText('£4.90', { exact: true })).toBeVisible();
  await expect(summary.getByText('Order total', { exact: true })).toBeVisible();
  await expect(summary.getByText('£29.38', { exact: true })).toBeVisible();
});

test('expired coupon is refused', async ({ page }) => {
  await addProduct(page, 'Compact keyboard');
  await openCheckout(page);
  await fillEmail(page, 'ada@example.com');
  await expectCustomer(page);
  await rejectCoupon(page, 'GONE20', 'This coupon has expired.');
  await expect(page).toHaveURL(/\/checkout$/);
  await expect(shown(page, 'Compact keyboard')).toBeVisible();
  await expect(shown(page, 'Qty 1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Place order' })).toBeEnabled();
});

test('coupon that matches no line is refused', async ({ page }) => {
  await addProduct(page, 'Compact keyboard');
  await openCheckout(page);
  await fillEmail(page, 'ada@example.com');
  await expectCustomer(page);
  await rejectCoupon(page, 'FURN10', "This coupon doesn't apply to any item in this order.");
  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.getByRole('button', { name: 'Place order' })).toBeEnabled();
});
