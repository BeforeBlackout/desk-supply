import { describe, expect, it } from 'vitest';
import { ConfirmationSendError } from '../src/services/confirmation-send-error.js';
import { assessmentWorld, createClock, createMailer } from './helpers/fakes.js';

async function paidOrder() {
  const world = assessmentWorld();
  const clock = createClock();
  const mailer = createMailer();
  const domain = world.domain(clock, mailer);
  const created = await domain.createOrder({
    email: 'ada@example.com',
    lines: [{ productId: 'keyboard', quantity: 1 }],
    couponCodes: [],
  });
  if (!created.ok) throw new Error(created.message);
  const paid = await domain.payOrder({ orderId: created.value.id, outcome: 'success' });
  if (!paid.ok) throw new Error(paid.message);
  return { world, domain, mailer, order: paid.value };
}

describe('deliverNextConfirmation', () => {
  it('queues a confirmed paid order, leaves the first try pending, then sends', async () => {
    const { world, domain, mailer, order } = await paidOrder();
    const first = await domain.deliverNextConfirmation();
    expect(first).toEqual({ orderId: order.id, status: 'pending' });
    expect(mailer.sends).toEqual([{ orderId: order.id, attemptCount: 0 }]);
    expect(world.outbox.get(order.id)?.status).toBe('pending');
    expect(world.outbox.get(order.id)?.attemptCount).toBe(1);
    expect(world.orders.get(order.id)?.paymentStatus).toBe('paid');
    const second = await domain.deliverNextConfirmation();
    expect(second).toEqual({ orderId: order.id, status: 'sent' });
    expect(world.outbox.get(order.id)?.status).toBe('sent');
    expect(world.outbox.get(order.id)?.attemptCount).toBe(2);
    expect(await domain.deliverNextConfirmation()).toBeNull();
  });

  it('does not queue a refunded order that has no outbox row', async () => {
    const { world, domain, order } = await paidOrder();
    const refunded = await domain.refundOrder({ orderId: order.id });
    if (!refunded.ok) throw new Error(refunded.message);
    expect(await domain.deliverNextConfirmation()).toBeNull();
    expect(world.outbox.size).toBe(0);
  });

  it('still sends a pending row after a refund', async () => {
    const { world, domain, order } = await paidOrder();
    await domain.deliverNextConfirmation();
    const refunded = await domain.refundOrder({ orderId: order.id });
    if (!refunded.ok) throw new Error(refunded.message);
    const sent = await domain.deliverNextConfirmation();
    expect(sent).toEqual({ orderId: order.id, status: 'sent' });
    expect(world.outbox.get(order.id)?.status).toBe('sent');
  });

  it('marks the outbox failed after three unsuccessful attempts', async () => {
    const world = assessmentWorld();
    const clock = createClock();
    const mailer = createMailer({ failWhen: () => true });
    const domain = world.domain(clock, mailer);
    const created = await domain.createOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'keyboard', quantity: 1 }],
      couponCodes: [],
    });
    if (!created.ok) throw new Error(created.message);
    const paid = await domain.payOrder({ orderId: created.value.id, outcome: 'success' });
    if (!paid.ok) throw new Error(paid.message);

    expect(await domain.deliverNextConfirmation()).toEqual({ orderId: paid.value.id, status: 'pending' });
    expect(await domain.deliverNextConfirmation()).toEqual({ orderId: paid.value.id, status: 'pending' });
    expect(await domain.deliverNextConfirmation()).toEqual({ orderId: paid.value.id, status: 'failed' });
    expect(world.outbox.get(paid.value.id)?.status).toBe('failed');
    expect(world.outbox.get(paid.value.id)?.attemptCount).toBe(3);
    expect(await domain.deliverNextConfirmation()).toBeNull();
    expect(mailer.sends).toHaveLength(3);
  });

  it('fails an unreadable payload without calling the mailer, then delivers the next order', async () => {
    const world = assessmentWorld();
    const clock = createClock();
    const mailer = createMailer({ failWhen: () => false });
    const domain = world.domain(clock, mailer);
    const corrupt = await domain.createOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'keyboard', quantity: 1 }],
      couponCodes: [],
    });
    if (!corrupt.ok) throw new Error(corrupt.message);
    const other = await domain.createOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'mouse', quantity: 1 }],
      couponCodes: [],
    });
    if (!other.ok) throw new Error(other.message);
    const paidCorrupt = await domain.payOrder({ orderId: corrupt.value.id, outcome: 'success' });
    if (!paidCorrupt.ok) throw new Error(paidCorrupt.message);
    const paidOther = await domain.payOrder({ orderId: other.value.id, outcome: 'success' });
    if (!paidOther.ok) throw new Error(paidOther.message);
    world.outbox.set(corrupt.value.id, {
      orderId: corrupt.value.id,
      attemptCount: 1,
      status: 'pending',
      payload: { broken: true },
      lastError: null,
    });

    const failed = await domain.deliverNextConfirmation();
    expect(failed).toEqual({ orderId: corrupt.value.id, status: 'failed' });
    expect(world.outbox.get(corrupt.value.id)).toMatchObject({
      status: 'failed',
      attemptCount: 1,
      lastError: 'Confirmation payload is unreadable.',
    });
    expect(mailer.sends).toEqual([]);

    const sent = await domain.deliverNextConfirmation();
    expect(sent).toEqual({ orderId: other.value.id, status: 'sent' });
    expect(mailer.sends).toEqual([{ orderId: other.value.id, attemptCount: 0 }]);
  });

  it('wraps a thrown mailer with the order id', async () => {
    const world = assessmentWorld();
    const clock = createClock();
    const domain = world.domain(clock, {
      async send() {
        throw new Error('smtp down');
      },
    });
    const created = await domain.createOrder({
      email: 'ada@example.com',
      lines: [{ productId: 'keyboard', quantity: 1 }],
      couponCodes: [],
    });
    if (!created.ok) throw new Error(created.message);
    const paid = await domain.payOrder({ orderId: created.value.id, outcome: 'success' });
    if (!paid.ok) throw new Error(paid.message);
    await expect(domain.deliverNextConfirmation()).rejects.toBeInstanceOf(ConfirmationSendError);
    await expect(domain.deliverNextConfirmation()).rejects.toMatchObject({ orderId: paid.value.id });
  });
});
