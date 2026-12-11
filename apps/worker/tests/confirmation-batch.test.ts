import type { ConfirmationPayload } from '@e-commerce/domain';
import { describe, expect, it } from 'vitest';
import { runConfirmationBatch, type ConfirmationBatchDeps } from '../src/orders/confirmation-batch.js';

const payload: ConfirmationPayload = {
  orderId: 'ord',
  customerEmail: 'ada@example.com',
  customerName: 'Ada',
  currency: 'GBP',
  deliveryCountry: 'GB',
  discountTotalMinor: 0,
  vatTotalMinor: 0,
  totalPayableMinor: 100,
  lines: [{ productName: 'Keyboard', quantity: 1, lineTotalMinor: 100 }],
};

function batch(overrides: Partial<ConfirmationBatchDeps> = {}): ConfirmationBatchDeps {
  return {
    claim: async () => null,
    send: async () => ({ ok: true }),
    finish: async (claim) => ({ orderId: claim.orderId, status: 'sent' }),
    log: () => undefined,
    error: () => undefined,
    ...overrides,
  };
}

describe('runConfirmationBatch', () => {
  it('stops when a claim with pending rows allowed returns nothing', async () => {
    const sends: string[] = [];
    await runConfirmationBatch(
      batch({
        claim: async () => null,
        send: async (input) => {
          sends.push(input.orderId);
          return { ok: true };
        },
      }),
    );
    expect(sends).toEqual([]);
  });

  it('takes at most 80 pending claims and can still discover in the same tick', async () => {
    let pendingLeft = 81;
    let discoveries = 1;
    const sends: string[] = [];
    const allowPending: boolean[] = [];
    await runConfirmationBatch(
      batch({
        claim: async (_handled, options) => {
          allowPending.push(options.allowPending);
          if (options.allowPending && pendingLeft > 0) {
            pendingLeft -= 1;
            const orderId = `pending-${pendingLeft}`;
            return { terminal: false, kind: 'pending', orderId, attemptCount: 2, payload: { ...payload, orderId } };
          }
          if (discoveries > 0) {
            discoveries -= 1;
            return { terminal: false, kind: 'discovery', orderId: 'fresh', attemptCount: 1, payload };
          }
          return null;
        },
        send: async (input) => {
          sends.push(input.orderId);
          return { ok: true };
        },
      }),
    );
    expect(pendingLeft).toBe(1);
    expect(discoveries).toBe(0);
    expect(sends.filter((id) => id.startsWith('pending-'))).toHaveLength(80);
    expect(sends).toContain('fresh');
    expect(allowPending.filter((allowed) => allowed)).toHaveLength(80);
    expect(allowPending.at(-2)).toBe(false);
    expect(sends.at(-1)).toBe('fresh');
  });

  it('counts a terminal pending failure toward the 80 and does not send it', async () => {
    const sends: string[] = [];
    await runConfirmationBatch(
      batch({
        claim: async (handled) => {
          if (handled.includes('bad')) return null;
          return { terminal: true, kind: 'pending', orderId: 'bad', status: 'failed' };
        },
        send: async (input) => {
          sends.push(input.orderId);
          return { ok: true };
        },
      }),
    );
    expect(sends).toEqual([]);
  });

  it('finishes a thrown send as a failure and does not claim that order again in the tick', async () => {
    const claimed: string[][] = [];
    const finished: string[] = [];
    await runConfirmationBatch(
      batch({
        claim: async (handled) => {
          claimed.push([...handled]);
          if (handled.length >= 1) return null;
          return { terminal: false, kind: 'discovery', orderId: 'ord-1', attemptCount: 1, payload };
        },
        send: async () => {
          throw new Error('smtp down');
        },
        finish: async (claim, result) => {
          finished.push(claim.orderId);
          expect(result).toEqual({ ok: false, message: 'smtp down' });
          return { orderId: claim.orderId, status: 'pending' };
        },
      }),
    );
    expect(finished).toEqual(['ord-1']);
    expect(claimed[1]).toEqual(['ord-1']);
  });

  it('continues after a unique conflict', async () => {
    let calls = 0;
    const sends: string[] = [];
    await runConfirmationBatch(
      batch({
        claim: async () => {
          calls += 1;
          if (calls === 1) throw Object.assign(new Error('unique'), { code: 'P2002' });
          if (calls === 2) {
            return { terminal: false, kind: 'discovery', orderId: 'ord-2', attemptCount: 1, payload };
          }
          return null;
        },
        send: async (input) => {
          sends.push(input.orderId);
          return { ok: true };
        },
      }),
    );
    expect(sends).toEqual(['ord-2']);
  });
});
