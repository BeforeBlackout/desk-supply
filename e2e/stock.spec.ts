import { expect, test } from '@playwright/test';
import {
  addProduct,
  expectCustomer,
  expectOrderRefused,
  fillEmail,
  openCheckout,
  orderSummary,
  placeOrder,
} from './shopper';

test('spare chair cannot be ordered', async ({ page }) => {
  await addProduct(page, 'Spare chair');
  await openCheckout(page);
  await fillEmail(page, 'ada@example.com');
  await expectCustomer(page);
  await expectOrderRefused(page, 'Not enough stock for Spare chair.');
});

test('last notebook refuses a second unit', async ({ page }) => {
  await addProduct(page, 'Last notebook');
  await page.getByRole('button', { name: 'Cart (1)' }).click();
  const cart = page.getByRole('dialog', { name: 'Your cart' });
  await cart.getByRole('button', { name: 'Increase Last notebook quantity' }).click();
  await expect(cart.getByText('2', { exact: true })).toBeVisible();
  await cart.getByRole('link', { name: 'Go to checkout' }).click();
  await expect(page).toHaveURL(/\/checkout$/);
  await fillEmail(page, 'ada@example.com');
  await expectCustomer(page);
  await expectOrderRefused(page, 'Not enough stock for Last notebook.');
});

test('place the last notebook', async ({ page }) => {
  await addProduct(page, 'Last notebook');
  await openCheckout(page);
  await fillEmail(page, 'ada@example.com');
  await expectCustomer(page);
  await placeOrder(page);

  const summary = orderSummary(page);
  await expect(summary.getByText('Last notebook', { exact: true })).toBeVisible();
  await expect(summary.getByText('Qty 1', { exact: true })).toBeVisible();
  await expect(summary.getByText('£12.00', { exact: true })).toHaveCount(2);
  await expect(summary.getByText('£2.40', { exact: true })).toBeVisible();
  await expect(summary.getByText('£14.40', { exact: true })).toBeVisible();
});

test('cable clip sells with no stock', async ({ page }) => {
  await addProduct(page, 'Cable clip');
  await openCheckout(page);
  await fillEmail(page, 'ada@example.com');
  await expectCustomer(page);
  await placeOrder(page);

  const summary = orderSummary(page);
  await expect(summary.getByText('Cable clip', { exact: true })).toBeVisible();
  await expect(summary.getByText('Qty 1', { exact: true })).toBeVisible();
  await expect(summary.getByText('£5.00', { exact: true })).toHaveCount(2);
  await expect(summary.getByText('£1.00', { exact: true })).toBeVisible();
  await expect(summary.getByText('£6.00', { exact: true })).toBeVisible();
});
