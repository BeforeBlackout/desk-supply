import { BadRequestException } from '@nestjs/common';
import { assert, describe, expect, it } from 'vitest';
import { decodeOrderCursor, encodeOrderCursor } from '../src/orders/order-cursor.js';

function encoded(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

describe('order cursors', () => {
  it('encodes a missing cursor as null', () => {
    expect(encodeOrderCursor(null)).toBeNull();
  });

  it('round-trips a next and a previous cursor', () => {
    const next = { createdAt: new Date('2026-06-01T12:00:00.000Z'), id: 'ord-20', direction: 'next' as const };
    const previous = { createdAt: new Date('2026-06-01T11:00:00.000Z'), id: 'ord-1', direction: 'prev' as const };
    const encodedNext = encodeOrderCursor(next);
    const encodedPrevious = encodeOrderCursor(previous);
    expect(encodedNext).toEqual(expect.any(String));
    expect(encodedPrevious).toEqual(expect.any(String));
    expect(decodeOrderCursor(encodedNext ?? '')).toEqual(next);
    expect(decodeOrderCursor(encodedPrevious ?? '')).toEqual(previous);
  });

  it('rejects an unreadable cursor', () => {
    const samples = [
      'not-a-cursor',
      encoded({}),
      encoded({ t: 'not-a-date', id: 'ord-1', d: 'next' }),
      encoded({ t: '2026-06-01T12:00:00.000Z', id: 'bad id', d: 'next' }),
      encoded({ t: '2026-06-01T12:00:00.000Z', id: 'ord-1', d: 'sideways' }),
    ];
    for (const sample of samples) {
      let caught: unknown;
      try {
        decodeOrderCursor(sample);
      } catch (error) {
        caught = error;
      }
      assert(caught instanceof BadRequestException);
      expect(caught.getResponse()).toEqual({
        code: 'invalid_cursor',
        message: 'The page cursor is not valid.',
      });
    }
  });
});
