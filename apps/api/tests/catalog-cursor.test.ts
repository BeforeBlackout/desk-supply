import { BadRequestException } from '@nestjs/common';
import { assert, describe, expect, it } from 'vitest';
import { decodeCursor, encodeCursor } from '../src/catalog/catalog-cursor.js';

function encoded(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

describe('catalog cursors', () => {
  it('encodes a missing cursor as null', () => {
    expect(encodeCursor(null)).toBeNull();
  });

  it('round-trips a next and a previous cursor', () => {
    const next = { unitNetMinor: 4800, id: 'keyboard', direction: 'next' as const };
    const previous = { unitNetMinor: 0, id: 'desk-lamp', direction: 'prev' as const };
    const encodedNext = encodeCursor(next);
    const encodedPrevious = encodeCursor(previous);
    expect(encodedNext).toEqual(expect.any(String));
    expect(encodedPrevious).toEqual(expect.any(String));
    expect(decodeCursor(encodedNext ?? '')).toEqual(next);
    expect(decodeCursor(encodedPrevious ?? '')).toEqual(previous);
  });

  it('rejects an unreadable cursor', () => {
    const samples = [
      'not-a-cursor',
      encoded({}),
      encoded({ p: 1.5, id: 'keyboard', d: 'next' }),
      encoded({ p: -1, id: 'keyboard', d: 'next' }),
      encoded({ p: 10, id: 'bad id', d: 'next' }),
      encoded({ p: 10, id: 'keyboard', d: 'sideways' }),
    ];
    for (const sample of samples) {
      let caught: unknown;
      try {
        decodeCursor(sample);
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
