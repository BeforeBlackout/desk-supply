import { describe, expect, it } from 'vitest';
import type { ConfirmationClaim, ConfirmationDelivery, DomainServices } from '../src/index.js';
import type { Mailer, MailerResult } from '../src/ports/mailer.js';
import { assessmentWorld, createClock, createMailer } from './helpers/fakes.js';

const TWO_MINUTES_MS = 2 * 60 * 1000;

async function paidOrder(mailer: Mailer = createMailer()) {
  const world = assessmentWorld();
  const clock = createClock();
  const domain = world.domain(clock, mailer);
  const created = await domain.createOrder({
    email: 'ada@example.com',
    lines: [{ productId: 'keyboard', quantity: 1 }],
    couponCodes: [],
  });
  if (!created.ok) throw new Error(created.message);
  const paid = await domain.payOrder({ orderId: created.value.id, outcome: 'success' });
  if (!paid.ok) throw new Error(paid.message);
  return { world, domain, clock, mailer, order: paid.value };
}

function isSendable(claim: ConfirmationClaim): claim is Extract<ConfirmationClaim, { terminal: false }> {
  return !claim.terminal;
}

async function deliverNext(domain: DomainServices, mailer: Mailer): Promise<ConfirmationDelivery | null> {
  const claim = await domain.claimNextConfirmation([], { allowPending: true });
  if (!claim) return null;
  if (!isSendable(claim)) return { orderId: claim.orderId, status: 'failed' };
  let result: MailerResult;
  try {
    result = await mailer.send({
      orderId: claim.orderId,
      attemptCount: claim.attemptCount - 1,
      payload: claim.payload,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The confirmation email could not be sent.';
    result = { ok: false, message };
  }
  return domain.finishConfirmation({
    orderId: claim.orderId,
    attemptCount: claim.attemptCount,
    result,
  });
}

describe('claimNextConfirmation', () => {
  it('sets claimedAt and attempt 1 on a discovery and does not call the mailer', async () => {
    const mailer = createMailer();
    const { world, domain, clock, order } = await paidOrder(mailer);
    const claim = await domain.claimNextConfirmation([], { allowPending: true });
    expect(claim).toMatchObject({
      terminal: false,
      kind: 'discovery',
      orderId: order.id,
      attemptCount: 1,
    });
    expect(mailer.sends).toEqual([]);
    expect(world.outbox.get(order.id)).toMatchObject({
      status: 'pending',
      attemptCount: 1,
      claimedAt: await clock.now(),
    });
  });

  it('skips a row claimed inside two minutes, then claims it again after the lease', async () => {
    const { world, domain, clock, order } = await paidOrder();
    const first = await domain.claimNextConfirmation([], { allowPending: true });
    expect(first).toMatchObject({ kind: 'discovery', attemptCount: 1 });
    expect(await domain.claimNextConfirmation([], { allowPending: true })).toBeNull();
    clock.advance(TWO_MINUTES_MS);
    const again = await domain.claimNextConfirmation([], { allowPending: true });
    expect(again).toMatchObject({ terminal: false, kind: 'pending', orderId: order.id, attemptCount: 2 });
    expect(world.outbox.get(order.id)?.attemptCount).toBe(2);
    expect(world.outbox.get(order.id)?.claimedAt).toEqual(await clock.now());
  });

  it('queues a confirmed paid order, leaves the first try pending, then sends', async () => {
    const mailer = createMailer();
    const { world, domain, order } = await paidOrder(mailer);
    const first = await deliverNext(domain, mailer);
    expect(first).toEqual({ orderId: order.id, status: 'pending' });
    expect(mailer.sends).toEqual([{ orderId: order.id, attemptCount: 0 }]);
    expect(world.outbox.get(order.id)).toMatchObject({ status: 'pending', attemptCount: 1, claimedAt: null });
    expect(world.orders.get(order.id)?.paymentStatus).toBe('paid');
    const second = await deliverNext(domain, mailer);
    expect(second).toEqual({ orderId: order.id, status: 'sent' });
    expect(world.outbox.get(order.id)).toMatchObject({ status: 'sent', attemptCount: 2, claimedAt: null });
    expect(await deliverNext(domain, mailer)).toBeNull();
  });

  it('does not queue a refunded order that has no outbox row', async () => {
    const { world, domain, order } = await paidOrder();
    const refunded = await domain.refundOrder({ orderId: order.id });
    if (!refunded.ok) throw new Error(refunded.message);
    expect(await domain.claimNextConfirmation([], { allowPending: true })).toBeNull();
    expect(world.outbox.size).toBe(0);
  });

  it('still sends a pending row after a refund', async () => {
    const mailer = createMailer();
    const { world, domain, order } = await paidOrder(mailer);
    await deliverNext(domain, mailer);
    const refunded = await domain.refundOrder({ orderId: order.id });
    if (!refunded.ok) throw new Error(refunded.message);
    const sent = await deliverNext(domain, mailer);
    expect(sent).toEqual({ orderId: order.id, status: 'sent' });
    expect(world.outbox.get(order.id)?.status).toBe('sent');
  });

  it('marks the outbox failed after three unsuccessful attempts and clears claimedAt', async () => {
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

    expect(await deliverNext(domain, mailer)).toEqual({ orderId: paid.value.id, status: 'pending' });
    expect(await deliverNext(domain, mailer)).toEqual({ orderId: paid.value.id, status: 'pending' });
    expect(await deliverNext(domain, mailer)).toEqual({ orderId: paid.value.id, status: 'failed' });
    expect(world.outbox.get(paid.value.id)).toMatchObject({ status: 'failed', attemptCount: 3, claimedAt: null });
    expect(await deliverNext(domain, mailer)).toBeNull();
    expect(mailer.sends).toHaveLength(3);
  });

  it('fails an unreadable payload on the claim without calling the mailer, then delivers the next order', async () => {
    const world = assessmentWorld();
    const clock = createClock();
    const mailer = createMailer({ failWhen: () => false });
    const domain = world.domain(clock, mailer);
    const corrupt = await placePaid(domain, 'keyboard');
    const other = await placePaid(domain, 'mouse');
    world.outbox.set(corrupt.id, {
      orderId: corrupt.id,
      attemptCount: 1,
      status: 'pending',
      payload: { broken: true },
      lastError: null,
      claimedAt: null,
      createdAt: new Date(0),
    });

    const failed = await domain.claimNextConfirmation([], { allowPending: true });
    expect(failed).toEqual({ terminal: true, kind: 'pending', orderId: corrupt.id, status: 'failed' });
    expect(world.outbox.get(corrupt.id)).toMatchObject({
      status: 'failed',
      attemptCount: 1,
      claimedAt: null,
      lastError: 'Confirmation payload is unreadable.',
    });
    expect(mailer.sends).toEqual([]);

    const sent = await deliverNext(domain, mailer);
    expect(sent).toEqual({ orderId: other.id, status: 'sent' });
    expect(mailer.sends).toEqual([{ orderId: other.id, attemptCount: 0 }]);
  });

  it('marks a readable row failed when the attempt count is already spent', async () => {
    const mailer = createMailer();
    const { world, domain, order } = await paidOrder(mailer);
    const claim = await domain.claimNextConfirmation([], { allowPending: true });
    if (!claim || claim.terminal) throw new Error('Expected a discovery claim.');
    const row = world.outbox.get(order.id);
    if (!row) throw new Error('Expected an outbox row.');
    row.attemptCount = 3;
    row.claimedAt = null;
    row.lastError = 'The confirmation email could not be sent.';

    const failed = await domain.claimNextConfirmation([], { allowPending: true });
    expect(failed).toEqual({ terminal: true, kind: 'pending', orderId: order.id, status: 'failed' });
    expect(mailer.sends).toEqual([]);
    expect(world.outbox.get(order.id)).toMatchObject({
      status: 'failed',
      attemptCount: 3,
      claimedAt: null,
      lastError: 'The confirmation email could not be sent.',
    });
  });

  it('finishes a thrown mailer as pending and keeps the claim row', async () => {
    const mailer: Mailer = {
      async send() {
        throw new Error('smtp down');
      },
    };
    const { world, domain, order } = await paidOrder(mailer);
    const claim = await domain.claimNextConfirmation([], { allowPending: true });
    if (!claim || claim.terminal) throw new Error('Expected a discovery claim.');
    expect(world.outbox.get(order.id)?.attemptCount).toBe(1);
    let result: MailerResult;
    try {
      result = await mailer.send({
        orderId: claim.orderId,
        attemptCount: claim.attemptCount - 1,
        payload: claim.payload,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The confirmation email could not be sent.';
      result = { ok: false, message };
    }
    const finished = await domain.finishConfirmation({
      orderId: claim.orderId,
      attemptCount: claim.attemptCount,
      result,
    });
    expect(finished).toEqual({ orderId: order.id, status: 'pending' });
    expect(world.outbox.get(order.id)).toMatchObject({
      status: 'pending',
      attemptCount: 1,
      claimedAt: null,
      lastError: 'smtp down',
    });
  });

  it('does not take a pending row when pending claims are closed, and can still discover', async () => {
    const mailer = createMailer({ failWhen: () => true });
    const world = assessmentWorld();
    const clock = createClock();
    const domain = world.domain(clock, mailer);
    const pending = await placePaid(domain, 'keyboard');
    await deliverNext(domain, mailer);
    const fresh = await placePaid(domain, 'mouse');

    const claim = await domain.claimNextConfirmation([], { allowPending: false });
    expect(claim).toMatchObject({ terminal: false, kind: 'discovery', orderId: fresh.id, attemptCount: 1 });
    expect(world.outbox.get(pending.id)).toMatchObject({ status: 'pending', attemptCount: 1 });
    expect(mailer.sends).toHaveLength(1);
  });
});

async function placePaid(domain: DomainServices, productId: string) {
  const created = await domain.createOrder({
    email: 'ada@example.com',
    lines: [{ productId, quantity: 1 }],
    couponCodes: [],
  });
  if (!created.ok) throw new Error(created.message);
  const paid = await domain.payOrder({ orderId: created.value.id, outcome: 'success' });
  if (!paid.ok) throw new Error(paid.message);
  return paid.value;
}
