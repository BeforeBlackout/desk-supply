import { expect, test } from '@playwright/test';
import { addProduct, expectCheckoutBlocked, fillEmail, openCheckout, shown } from './shopper';

test('unknown email stays on checkout', async ({ page }) => {
  await addProduct(page, 'Compact keyboard');
  await openCheckout(page);
  await fillEmail(page, 'nobody@example.com');
  await expectCheckoutBlocked(page, 'No customer has this email.');
});

test('ambiguous email stays on checkout', async ({ page }) => {
  await addProduct(page, 'Compact keyboard');
  await openCheckout(page);
  await fillEmail(page, 'dup@example.com');
  await expectCheckoutBlocked(page, 'More than one customer has this email.');
});

test('empty cart stays on checkout', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Cart (0)' }).click();
  await expect(page.getByRole('heading', { name: 'Your cart' })).toBeVisible();
  await expect(shown(page, 'Your cart is empty.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to checkout' })).toHaveCount(0);

  await page.goto('/checkout');
  await expect(shown(page, 'Your cart is empty.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Place order' })).toBeDisabled();
  await expect(shown(page, 'Add a product before placing your order.')).toBeVisible();
});
