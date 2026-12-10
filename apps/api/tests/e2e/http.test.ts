import { prisma } from '@e-commerce/data';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/configure-app.js';
import { disconnectDb, resetFixtures } from '../helpers/db.js';

function readOrderId(body: unknown): string {
  if (!body || typeof body !== 'object' || !('id' in body) || typeof body.id !== 'string' || body.id.length === 0) {
    throw new Error('The created order did not include an id.');
  }
  return body.id;
}

describe('API HTTP', () => {
  let app: INestApplication;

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
    const response = await request(app.getHttpServer()).post('/orders').send({ email: 'not-an-email', lines: [] });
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

    const created = await request(app.getHttpServer()).post('/orders').send(body);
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
    const unknown = await request(app.getHttpServer())
      .post('/orders')
      .send({ email: 'ada@example.com', lines: [{ productId: 'missing', quantity: 1 }] });
    expect(unknown.status).toBe(404);
    expect(unknown.body).toMatchObject({ code: 'product_not_found' });

    const stock = await request(app.getHttpServer())
      .post('/orders')
      .send({ email: 'ada@example.com', lines: [{ productId: 'sold-out-chair', quantity: 1 }] });
    expect(stock.status).toBe(409);
    expect(stock.body).toMatchObject({ code: 'insufficient_stock' });

    const coupon = await request(app.getHttpServer())
      .post('/orders')
      .send({ email: 'ada@example.com', lines: [{ productId: 'keyboard', quantity: 1 }], couponCodes: ['FURN10'] });
    expect(coupon.status).toBe(422);
    expect(coupon.body).toMatchObject({ code: 'coupon_invalid' });
  });

  it('maps missing rates to 503', async () => {
    await prisma.vatRate.delete({ where: { country: 'GB' } });
    const response = await request(app.getHttpServer())
      .post('/orders')
      .send({ email: 'ada@example.com', lines: [{ productId: 'keyboard', quantity: 1 }] });
    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({ code: 'rates_unavailable' });
  });

  it('returns 404 for an unknown order', async () => {
    const response = await request(app.getHttpServer()).get('/orders/missing-order');
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: 'order_not_found' });
  });
});
