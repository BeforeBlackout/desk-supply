import { expect, test, type APIRequestContext } from '@playwright/test';
import {
  addProduct,
  expectCustomer,
  fillEmail,
  forcePaymentOutcome,
  openCheckout,
  placeOrder,
  shown,
} from './shopper';

const api = 'http://localhost:3101';

async function orders(request: APIRequestContext) {
  const response = await request.get(`${api}/orders`);
  expect(response.ok()).toBe(true);
  const body: unknown = await response.json();
  if (!body || typeof body !== 'object' || !('total' in body) || typeof body.total !== 'number'
    || !('orders' in body) || !Array.isArray(body.orders)) throw new Error('Invalid orders page');
  const first: unknown = body.orders[0];
  const id = first && typeof first === 'object' && 'id' in first && typeof first.id === 'string' ? first.id : null;
  return { total: body.total, firstId: id };
}

async function lampQuote(request: APIRequestContext, quantity: number) {
  return request.post(`${api}/orders/quote`, {
    data: { email: 'ada@example.com', lines: [{ productId: 'gbp-lamp', quantity }], couponCodes: [] },
  });
}

test('mobile checkout retries a committed create after the response is lost', async ({ page, request }) => {
  const unexpected: string[] = [];
  page.on('pageerror', (error) => unexpected.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('503 (Service Unavailable)')) {
      unexpected.push(message.text());
    }
  });
  expect((await lampQuote(request, 4)).ok()).toBe(true);
  const ordersBefore = await orders(request);
  await page.setViewportSize({ width: 390, height: 844 });
  await addProduct(page, 'Desk lamp');
  await openCheckout(page);
  await fillEmail(page, 'ada@example.com');
  await expectCustomer(page);
  const place = page.getByRole('button', { name: 'Place order' });
  await expect(place).toBeEnabled();

  const requests: string[] = [];
  await page.route('**/checkout', async (route) => {
    const checkoutRequest = route.request();
    const body = checkoutRequest.postData();
    if (checkoutRequest.method() !== 'POST' || !body?.includes('idempotencyKey')) {
      await route.continue();
      return;
    }
    requests.push(body);
    if (requests.length > 1) {
      await route.continue();
      return;
    }
    const committed = await route.fetch();
    expect(committed.ok()).toBe(true);
    await route.fulfill({ status: 503, body: 'Response lost after commit' });
  });

  await place.click();
  await expect(page.getByText('The order could not be placed.')).toBeVisible();
  const original = await orders(request);
  expect(original.total).toBe(ordersBefore.total + 1);
  expect((await lampQuote(request, 4)).status()).toBe(409);
  expect((await lampQuote(request, 3)).ok()).toBe(true);

  expect(await placeOrder(page)).toBe(original.firstId);
  expect(requests).toEqual([requests[0], requests[0]]);
  expect(await orders(request)).toEqual(original);
  expect((await lampQuote(request, 3)).ok()).toBe(true);
  expect(unexpected).toEqual([]);
});

test('a concurrent payment removes the stale action after a conflict', async ({ page, request }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const created = await request.post(`${api}/orders`, {
    headers: { 'Idempotency-Key': 'browser-payment-conflict' },
    data: { email: 'ada@example.com', lines: [{ productId: 'gbp-lamp', quantity: 1 }], couponCodes: [] },
  });
  expect(created.status()).toBe(201);
  const { firstId: id } = await orders(request);
  if (!id) throw new Error('Missing order id');

  await page.goto('/orders');
  const row = page.getByRole('article', { name: `Order ${id}` }).filter({ visible: true });
  await expect(row.getByRole('link', { name: 'Pay now' })).toBeVisible();
  await row.getByRole('link', { name: `Open order ${id}` }).click();
  const processing = page.getByRole('heading', { name: 'Processing payment', exact: true });
  let submissions = 0;
  await page.route(`**/orders/${id}/paying?*`, async (route) => {
    if (route.request().method() === 'POST') {
      submissions += 1;
      const paid = await request.post(`${api}/orders/${id}/payments`, { data: { outcome: 'success' } });
      expect(paid.status()).toBe(201);
    }
    await route.continue();
  });
  await forcePaymentOutcome(page, 'failure');
  await page.getByRole('link', { name: 'Purchase' }).click();
  await expect(processing).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Order confirmed' })).toBeVisible();
  await expect(shown(page, 'Paid')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Purchase' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to orders' }).click();
  await expect(row.getByText('Paid', { exact: true })).toBeVisible();
  await expect(row.getByRole('link', { name: 'Pay now' })).toHaveCount(0);
  await row.getByRole('link', { name: `Open order ${id}` }).click();
  await expect(page).toHaveURL(new RegExp(`/orders/${id}$`));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Order confirmed' })).toBeVisible();
  expect(submissions).toBe(1);
  expect(pageErrors).toEqual([]);
});

test('a missing order shows not-found on detail and on the payment route', async ({ page }) => {
  for (const suffix of ['', '/paying?outcome=success']) {
    await page.goto(`/orders/missing-web-reliability${suffix}`);
    await expect(page.getByText('This page could not be found.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Retry order read' })).toHaveCount(0);
  }
});
