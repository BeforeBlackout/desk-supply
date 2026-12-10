import { expect, type Page } from '@playwright/test';

const paymentTimeout = 10_000;

export async function addProduct(page: Page, name: string) {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Search products' }).fill(name);
  await expect(page.getByText('1 item', { exact: true })).toBeVisible();
  const card = page.getByRole('article').filter({
    has: page.getByRole('heading', { name, exact: true }),
  });
  await card.getByRole('button', { name: '＋ Add' }).click();
  await expect(page.getByRole('button', { name: 'Cart (1)' })).toBeVisible();
}

export async function openCheckout(page: Page, count = 1) {
  await page.getByRole('button', { name: `Cart (${count})` }).click();
  await page.getByRole('link', { name: 'Go to checkout' }).click();
  await expect(page).toHaveURL(/\/checkout$/);
}

export async function fillEmail(page: Page, email: string) {
  await page.getByLabel('Email address').fill(email);
}

export function shown(page: Page, text: string) {
  return page.getByText(text, { exact: true }).filter({ visible: true });
}

export async function expectCustomer(page: Page) {
  await expect(shown(page, 'GB shopper')).toBeVisible();
  await expect(shown(page, 'United Kingdom')).toBeVisible();
}

export async function expectIrelandCustomer(page: Page) {
  await expect(shown(page, 'IE shopper')).toBeVisible();
  await expect(shown(page, 'Ireland')).toBeVisible();
}

export async function applyCoupon(page: Page, code: string, appliedText: string) {
  await page.getByLabel('Coupon code').fill(code);
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText(appliedText)).toBeVisible();
  await expect(page.getByRole('status', { name: 'Calculating new total' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Place order' })).toBeEnabled();
}

export async function applyFurn10(page: Page) {
  await applyCoupon(page, 'FURN10', '10% off furniture');
  await expect(page.getByText('−£3.20')).toBeVisible();
}

export async function rejectCoupon(page: Page, code: string, message: string) {
  await page.getByLabel('Coupon code').fill(code);
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(shown(page, message)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove' })).toHaveCount(0);
}

export async function expectOrderRefused(page: Page, message: string) {
  await expect(shown(page, message)).toHaveCount(2);
  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.getByRole('button', { name: 'Place order' })).toBeDisabled();
}

export function orderSummary(page: Page) {
  return page
    .getByRole('complementary')
    .filter({ has: page.getByRole('heading', { name: 'Order summary', exact: true }) })
    .filter({ visible: true });
}

export async function placeOrder(page: Page) {
  await expect(page.getByRole('button', { name: 'Place order' })).toBeEnabled();
  await expect(page.getByRole('status', { name: 'Calculating new total' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page).toHaveURL(/\/orders\/[^/?#]+$/);
  const id = new URL(page.url()).pathname.split('/').at(-1);
  if (!id) throw new Error('Order id missing from the URL');
  await expect(page.getByRole('heading', { name: `Order #${id}` })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cart (0)' })).toBeVisible();
  return id;
}

export async function placeKeyboard(page: Page) {
  await addProduct(page, 'Compact keyboard');
  await openCheckout(page);
  await fillEmail(page, 'ada@example.com');
  await expectCustomer(page);
  return placeOrder(page);
}

export async function expectCheckoutBlocked(page: Page, message: string) {
  const fieldMessage = page
    .getByRole('heading', { name: 'Customer details', exact: true })
    .locator('xpath=ancestor::section[1]')
    .getByText(message, { exact: true });
  await expect(fieldMessage).toBeVisible();
  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.getByRole('button', { name: 'Place order' })).toBeDisabled();
  await expect(shown(page, 'Compact keyboard')).toBeVisible();
  await expect(shown(page, 'Qty 1')).toBeVisible();
  await expect(shown(page, 'United Kingdom')).toHaveCount(0);
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Force the next Purchase / Pay now click to a known outcome (80% success rate in the app). */
export async function forcePaymentOutcome(page: Page, outcome: 'success' | 'failure') {
  await page.evaluate((wanted) => {
    Math.random = () => (wanted === 'success' ? 0 : 0.99);
  }, outcome);
}

export async function purchase(page: Page, outcome: 'success' | 'failure' = 'success') {
  await forcePaymentOutcome(page, outcome);
  await page.getByRole('link', { name: 'Purchase' }).click();
}

export async function expectProcessing(page: Page, id: string, outcome: 'success' | 'failure') {
  await expect(page).toHaveURL(new RegExp(`/orders/${escapeRegExp(id)}/paying\\?outcome=${outcome}$`));
  const processing = page
    .getByRole('main')
    .filter({ has: page.getByRole('heading', { name: 'Processing payment', exact: true }) })
    .filter({ visible: true });
  await expect(processing.getByRole('heading', { name: 'Processing payment' })).toBeVisible();
  await expect(processing.getByText(`#${id}`, { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Shop', exact: true }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Orders', exact: true }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: `Order #${id}` })).toBeVisible({ timeout: paymentTimeout });
}
