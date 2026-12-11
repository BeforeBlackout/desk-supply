import { prisma } from '@e-commerce/data';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/configure-app.js';
import { disconnectDb, resetFixtures } from '../helpers/db.js';

const adaKeyboard = {
  email: 'ada@example.com',
  lines: [{ productId: 'keyboard', quantity: 1 }],
  couponCodes: [] as string[],
};

let keySeq = 0;

function readOrderId(body: unknown): string {
  if (!body || typeof body !== 'object' || !('id' in body) || typeof body.id !== 'string' || body.id.length === 0) {
    throw new Error('The created order did not include an id.');
  }
  return body.id;
}

describe('API HTTP', () => {
  let app: INestApplication;

  function postOrder(key?: string) {
    keySeq += 1;
    return request(app.getHttpServer())
      .post('/orders')
      .set('Idempotency-Key', key ?? `http-${keySeq}`);
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
  });

  beforeEach(async () => {
    await resetFixtures();
  });

  afterAll(async () => {
    await app.close();
    await disconnectDb();
  });

  it('lists catalog prices', async () => {
    const response = await request(app.getHttpServer()).get('/catalog').query({ currency: 'GBP' });
    expect(response.status).toBe(200);
    expect(response.body.currency).toBe('GBP');
    expect(response.body.products.length).toBe(20);
    expect(response.body.total).toBeGreaterThan(20);
  });

  it('looks up a customer by email', async () => {
    const response = await request(app.getHttpServer()).get('/customers').query({ email: 'ada@example.com' });
    expect(response.status).toBe(200);
    expect(response.body.email).toBe('ada@example.com');
    expect(response.body.deliveryCountry).toBe('GB');
  });

  it('maps unknown and ambiguous customers to 422', async () => {
    const missing = await request(app.getHttpServer()).get('/customers').query({ email: 'nobody@example.com' });
    expect(missing.status).toBe(422);
    expect(missing.body).toMatchObject({ code: 'customer_not_found' });
    expect(typeof missing.body.message).toBe('string');
    const ambiguous = await request(app.getHttpServer()).get('/customers').query({ email: 'dup@example.com' });
    expect(ambiguous.status).toBe(422);
    expect(ambiguous.body).toMatchObject({ code: 'customer_ambiguous' });
  });

  it('returns 400 for a malformed create body', async () => {
    const response = await postOrder().send({ email: 'not-an-email', lines: [] });
    expect(response.status).toBe(400);
  });

  it('quotes, creates, pays, lists, and refunds', async () => {
    const body = {
      email: 'ada@example.com',
      lines: [{ productId: 'keyboard', quantity: 1 }],
      couponCodes: [],
    };
    const quoted = await request(app.getHttpServer()).post('/orders/quote').send(body);
    expect(quoted.status).toBe(201);
    expect(quoted.body.totalPayableMinor).toBeGreaterThan(0);

    const created = await postOrder().send(body);
    expect(created.status).toBe(201);
    expect(created.body.actions).toEqual(['pay']);
    const orderId = readOrderId(created.body);

    const listed = await request(app.getHttpServer()).get('/orders');
    expect(listed.status).toBe(200);
    expect(listed.body.orders.some((order: { id: string }) => order.id === orderId)).toBe(true);

    const detail = await request(app.getHttpServer()).get(`/orders/${orderId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.id).toBe(orderId);

    const failed = await request(app.getHttpServer()).post(`/orders/${orderId}/payments`).send({ outcome: 'failure' });
    expect(failed.status).toBe(201);
    expect(failed.body.paymentStatus).toBe('failed');

    const paid = await request(app.getHttpServer()).post(`/orders/${orderId}/payments`).send({ outcome: 'success' });
    expect(paid.status).toBe(201);
    expect(paid.body.paymentStatus).toBe('paid');
    expect(paid.body.actions).toEqual(['refund']);

    const refunded = await request(app.getHttpServer()).post(`/orders/${orderId}/refund`).send({});
    expect(refunded.status).toBe(200);
    expect(refunded.body.status).toBe('refunded');
    const counts = await prisma.customer.findUniqueOrThrow({ where: { id: 'cust-gb' } });
    expect(counts.completedOrdersCount).toBe(1);
    expect(counts.abandonedOrdersCount).toBe(0);
  });

  it('maps create failures to the documented statuses', async () => {
    const unknown = await postOrder().send({ email: 'ada@example.com', lines: [{ productId: 'missing', quantity: 1 }] });
    expect(unknown.status).toBe(404);
    expect(unknown.body).toMatchObject({ code: 'product_not_found' });

    const stock = await postOrder().send({ email: 'ada@example.com', lines: [{ productId: 'sold-out-chair', quantity: 1 }] });
    expect(stock.status).toBe(409);
    expect(stock.body).toMatchObject({ code: 'insufficient_stock' });

    const coupon = await postOrder().send({
      email: 'ada@example.com',
      lines: [{ productId: 'keyboard', quantity: 1 }],
      couponCodes: ['FURN10'],
    });
    expect(coupon.status).toBe(422);
    expect(coupon.body).toMatchObject({ code: 'coupon_invalid' });
  });

  it('maps missing rates to 503', async () => {
    await prisma.vatRate.delete({ where: { country: 'GB' } });
    const response = await postOrder().send({ email: 'ada@example.com', lines: [{ productId: 'keyboard', quantity: 1 }] });
    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({ code: 'rates_unavailable' });
  });

  it('returns 404 for an unknown order', async () => {
    const response = await request(app.getHttpServer()).get('/orders/missing-order');
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: 'order_not_found' });
  });

  it('rejects a catalog query that is missing, not a currency, or has an extra key', async () => {
    const missing = await request(app.getHttpServer()).get('/catalog');
    expect(missing.status).toBe(400);
    const other = await request(app.getHttpServer()).get('/catalog').query({ currency: 'USD' });
    expect(other.status).toBe(400);
    const extra = await request(app.getHttpServer()).get('/catalog').query({ currency: 'GBP', email: 'ada@example.com' });
    expect(extra.status).toBe(400);
  });

  it('rejects an unreadable catalog cursor', async () => {
    const response = await request(app.getHttpServer()).get('/catalog').query({ currency: 'GBP', cursor: 'not-a-cursor' });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'invalid_cursor' });
    expect(typeof response.body.message).toBe('string');
  });

  it('pages the catalog with the opaque next cursor', async () => {
    const first = await request(app.getHttpServer()).get('/catalog').query({ currency: 'GBP' });
    expect(first.status).toBe(200);
    expect(first.body.previousCursor).toBeNull();
    expect(typeof first.body.nextCursor).toBe('string');
    const second = await request(app.getHttpServer())
      .get('/catalog')
      .query({ currency: 'GBP', cursor: first.body.nextCursor });
    expect(second.status).toBe(200);
    expect(second.body.products.length).toBeGreaterThan(0);
    expect(typeof second.body.previousCursor).toBe('string');
    const firstIds = new Set(first.body.products.map((product: { id: string }) => product.id));
    expect(second.body.products.some((product: { id: string }) => firstIds.has(product.id))).toBe(false);
  });

  it('returns requested product ids and no cursors', async () => {
    const response = await request(app.getHttpServer()).get('/catalog').query({ currency: 'GBP', ids: 'keyboard, mouse' });
    expect(response.status).toBe(200);
    expect(response.body.products.map((product: { id: string }) => product.id)).toEqual(['keyboard', 'mouse']);
    expect(response.body.nextCursor).toBeNull();
    expect(response.body.previousCursor).toBeNull();
  });

  it('returns 500 when a catalog conversion has no FX quote', async () => {
    await prisma.fxQuote.delete({ where: { id: 'fx-eur-gbp' } });
    const response = await request(app.getHttpServer()).get('/catalog').query({ currency: 'GBP' });
    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({
      code: 'fx_quote_not_stored',
      message: 'FX quote EUR→GBP is not stored.',
    });
    expect(response.body.code).not.toBe('rates_unavailable');
    expect(response.body.products).toBeUndefined();
  });

  it('returns 400 for an invalid pay body, customer email, quantity, duplicate line, or extra field', async () => {
    const pay = await request(app.getHttpServer()).post('/orders/missing-order/payments').send({ outcome: 'maybe' });
    expect(pay.status).toBe(400);
    const customer = await request(app.getHttpServer()).get('/customers').query({ email: 'not-an-email' });
    expect(customer.status).toBe(400);
    const quantity = await request(app.getHttpServer())
      .post('/orders')
      .send({ email: 'ada@example.com', lines: [{ productId: 'keyboard', quantity: 0 }] });
    expect(quantity.status).toBe(400);
    const duplicate = await request(app.getHttpServer())
      .post('/orders')
      .send({
        email: 'ada@example.com',
        lines: [
          { productId: 'keyboard', quantity: 1 },
          { productId: 'keyboard', quantity: 2 },
        ],
      });
    expect(duplicate.status).toBe(400);
    const extra = await request(app.getHttpServer())
      .post('/orders')
      .send({ ...adaKeyboard, note: 'nope' });
    expect(extra.status).toBe(400);
  });

  it('maps customer failures on quote and create and writes no order', async () => {
    const cases = [
      { email: 'nobody@example.com', code: 'customer_not_found' },
      { email: 'dup@example.com', code: 'customer_ambiguous' },
    ];
    for (const entry of cases) {
      const body = { email: entry.email, lines: [{ productId: 'keyboard', quantity: 1 }] };
      const quoted = await request(app.getHttpServer()).post('/orders/quote').send(body);
      expect(quoted.status).toBe(422);
      expect(quoted.body).toMatchObject({ code: entry.code });
      expect(typeof quoted.body.message).toBe('string');
      const created = await postOrder().send(body);
      expect(created.status).toBe(422);
      expect(created.body).toMatchObject({ code: entry.code });
    }
    expect(await prisma.order.count()).toBe(0);
  });

  it('maps an unpriced product on quote and create and writes no order', async () => {
    const body = { email: 'ada@example.com', lines: [{ productId: 'unpriced', quantity: 1 }] };
    const quoted = await request(app.getHttpServer()).post('/orders/quote').send(body);
    expect(quoted.status).toBe(422);
    expect(quoted.body).toMatchObject({ code: 'product_not_priced' });
    expect(typeof quoted.body.message).toBe('string');
    const created = await postOrder().send(body);
    expect(created.status).toBe(422);
    expect(created.body).toMatchObject({ code: 'product_not_priced' });
    expect(await prisma.order.count()).toBe(0);
  });

  it('maps a refund or payment that is not allowed to 409', async () => {
    const created = await postOrder().send(adaKeyboard);
    expect(created.status).toBe(201);
    const orderId = readOrderId(created.body);

    const early = await request(app.getHttpServer()).post(`/orders/${orderId}/refund`).send({});
    expect(early.status).toBe(409);
    expect(early.body).toMatchObject({ code: 'refund_not_allowed' });
    expect(typeof early.body.message).toBe('string');

    const paid = await request(app.getHttpServer()).post(`/orders/${orderId}/payments`).send({ outcome: 'success' });
    expect(paid.status).toBe(201);
    const refunded = await request(app.getHttpServer()).post(`/orders/${orderId}/refund`).send({});
    expect(refunded.status).toBe(200);

    const again = await request(app.getHttpServer()).post(`/orders/${orderId}/refund`).send({});
    expect(again.status).toBe(409);
    expect(again.body).toMatchObject({ code: 'refund_not_allowed' });
    const payAfter = await request(app.getHttpServer()).post(`/orders/${orderId}/payments`).send({ outcome: 'success' });
    expect(payAfter.status).toBe(409);
    expect(payAfter.body).toMatchObject({ code: 'payment_not_allowed' });
    expect(typeof payAfter.body.message).toBe('string');
  });

  it('maps pay after expiry to 409', async () => {
    const created = await postOrder().send(adaKeyboard);
    expect(created.status).toBe(201);
    const orderId = readOrderId(created.body);
    await prisma.order.update({
      where: { id: orderId },
      data: { expiresAt: new Date('2020-01-01T00:00:00.000Z') },
    });
    const response = await request(app.getHttpServer()).post(`/orders/${orderId}/payments`).send({ outcome: 'success' });
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: 'payment_not_allowed' });
    expect(typeof response.body.message).toBe('string');
  });

  it('requires an idempotency key and replays the same order', async () => {
    const missing = await request(app.getHttpServer()).post('/orders').send(adaKeyboard);
    expect(missing.status).toBe(400);
    expect(missing.body).toMatchObject({ code: 'invalid_idempotency_key' });
    const blank = await request(app.getHttpServer()).post('/orders').set('Idempotency-Key', '   ').send(adaKeyboard);
    expect(blank.status).toBe(400);
    expect(blank.body).toMatchObject({ code: 'invalid_idempotency_key' });
    const oversized = await request(app.getHttpServer())
      .post('/orders')
      .set('Idempotency-Key', 'k'.repeat(201))
      .send(adaKeyboard);
    expect(oversized.status).toBe(400);
    expect(oversized.body).toMatchObject({ code: 'invalid_idempotency_key' });

    const created = await postOrder('replay-key').send(adaKeyboard);
    expect(created.status).toBe(201);
    const orderId = readOrderId(created.body);
    const again = await postOrder('replay-key').send(adaKeyboard);
    expect(again.status).toBe(201);
    expect(readOrderId(again.body)).toBe(orderId);
    expect(await prisma.order.count()).toBe(1);
    expect(await prisma.product.findUniqueOrThrow({ where: { id: 'keyboard' } })).toMatchObject({ inStock: 9 });

    const conflict = await postOrder('replay-key').send({
      email: 'ada@example.com',
      lines: [{ productId: 'mouse', quantity: 1 }],
      couponCodes: [],
    });
    expect(conflict.status).toBe(409);
    expect(conflict.body).toMatchObject({ code: 'idempotency_conflict' });
    expect(await prisma.product.findUniqueOrThrow({ where: { id: 'mouse' } })).toMatchObject({ inStock: 10 });

    const boundary = await postOrder('b'.repeat(200)).send({
      email: 'ada@example.com',
      lines: [{ productId: 'mouse', quantity: 1 }],
      couponCodes: [],
    });
    expect(boundary.status).toBe(201);
    expect(await prisma.product.findUniqueOrThrow({ where: { id: 'mouse' } })).toMatchObject({ inStock: 9 });
  });

  it('accepts the same key after a create that stored nothing', async () => {
    const blocked = await postOrder('reuse-key').send({
      email: 'ada@example.com',
      lines: [{ productId: 'sold-out-chair', quantity: 1 }],
      couponCodes: [],
    });
    expect(blocked.status).toBe(409);
    expect(blocked.body).toMatchObject({ code: 'insufficient_stock' });
    const created = await postOrder('reuse-key').send(adaKeyboard);
    expect(created.status).toBe(201);
    expect(await prisma.order.count()).toBe(1);
    expect(await prisma.product.findUniqueOrThrow({ where: { id: 'keyboard' } })).toMatchObject({ inStock: 9 });
  });

  it('lets one of two overlapping creates reserve the last unit', async () => {
    const body = {
      email: 'ada@example.com',
      lines: [{ productId: 'last-unit', quantity: 1 }],
      couponCodes: [] as string[],
    };
    const [first, second] = await Promise.all([postOrder('last-a').send(body), postOrder('last-b').send(body)]);
    const statuses = [first.status, second.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);
    const blocked = first.status === 409 ? first : second;
    expect(blocked.body).toMatchObject({ code: 'insufficient_stock' });
    expect(await prisma.order.count()).toBe(1);
    expect(await prisma.product.findUniqueOrThrow({ where: { id: 'last-unit' } })).toMatchObject({ inStock: 0 });
  });

  it('returns one order when two creates share an idempotency key', async () => {
    const [first, second] = await Promise.all([
      postOrder('shared-key').send(adaKeyboard),
      postOrder('shared-key').send(adaKeyboard),
    ]);
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(readOrderId(first.body)).toBe(readOrderId(second.body));
    expect(await prisma.order.count()).toBe(1);
    expect(await prisma.product.findUniqueOrThrow({ where: { id: 'keyboard' } })).toMatchObject({ inStock: 9 });
  });

  it('lets one of two overlapping refunds restock once', async () => {
    const created = await postOrder().send(adaKeyboard);
    expect(created.status).toBe(201);
    const orderId = readOrderId(created.body);
    const paid = await request(app.getHttpServer()).post(`/orders/${orderId}/payments`).send({ outcome: 'success' });
    expect(paid.status).toBe(201);
    const [first, second] = await Promise.all([
      request(app.getHttpServer()).post(`/orders/${orderId}/refund`).send({}),
      request(app.getHttpServer()).post(`/orders/${orderId}/refund`).send({}),
    ]);
    const statuses = [first.status, second.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);
    const blocked = first.status === 409 ? first : second;
    expect(blocked.body).toMatchObject({ code: 'refund_not_allowed' });
    expect(await prisma.product.findUniqueOrThrow({ where: { id: 'keyboard' } })).toMatchObject({ inStock: 10 });
  });

  it('pages orders and filters by id and date range', async () => {
    for (let index = 0; index < 21; index += 1) {
      const created = await postOrder(`page-${index}`).send({
        email: 'ada@example.com',
        lines: [{ productId: 'oversell-clip', quantity: 1 }],
        couponCodes: [],
      });
      expect(created.status).toBe(201);
    }
    const oldest = await prisma.order.findFirstOrThrow({ orderBy: { createdAt: 'asc' } });
    await prisma.order.update({
      where: { id: oldest.id },
      data: { createdAt: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000) },
    });

    const first = await request(app.getHttpServer()).get('/orders');
    expect(first.status).toBe(200);
    expect(first.body.orders).toHaveLength(20);
    expect(first.body.total).toBe(21);
    expect(first.body.limit).toBe(20);
    expect(first.body.previousCursor).toBeNull();
    expect(typeof first.body.nextCursor).toBe('string');
    const second = await request(app.getHttpServer()).get('/orders').query({ cursor: first.body.nextCursor });
    expect(second.status).toBe(200);
    expect(second.body.orders).toHaveLength(1);
    expect(second.body.total).toBe(21);
    expect(typeof second.body.previousCursor).toBe('string');
    const firstIds = new Set(first.body.orders.map((order: { id: string }) => order.id));
    expect(firstIds.has(second.body.orders[0].id)).toBe(false);

    const match = await request(app.getHttpServer()).get('/orders').query({ q: oldest.id.slice(0, 8) });
    expect(match.status).toBe(200);
    expect(match.body.orders.some((order: { id: string }) => order.id === oldest.id)).toBe(true);
    const hashed = await request(app.getHttpServer()).get('/orders').query({ q: `#${oldest.id}` });
    expect(hashed.status).toBe(200);
    expect(hashed.body.total).toBe(1);
    expect(hashed.body.orders[0].id).toBe(oldest.id);

    const recent = await request(app.getHttpServer()).get('/orders').query({ range: '30d' });
    expect(recent.status).toBe(200);
    expect(recent.body.total).toBe(20);
    expect(recent.body.orders.some((order: { id: string }) => order.id === oldest.id)).toBe(false);

    const older = new Date();
    older.setMonth(older.getMonth() - 8);
    await prisma.order.update({ where: { id: oldest.id }, data: { createdAt: older } });
    const halfYear = await request(app.getHttpServer()).get('/orders').query({ range: '6m' });
    expect(halfYear.status).toBe(200);
    expect(halfYear.body.total).toBe(20);
    expect(halfYear.body.orders.some((order: { id: string }) => order.id === oldest.id)).toBe(false);

    const badCursor = await request(app.getHttpServer()).get('/orders').query({ cursor: 'not-a-cursor' });
    expect(badCursor.status).toBe(400);
    expect(badCursor.body).toMatchObject({ code: 'invalid_cursor' });
  });
});
