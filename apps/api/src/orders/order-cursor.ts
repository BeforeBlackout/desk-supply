import { BadRequestException } from '@nestjs/common';
import type { OrderListCursor } from '@e-commerce/domain';

const CURSOR_ID = /^[A-Za-z0-9-]+$/;

export function encodeOrderCursor(cursor: OrderListCursor | null): string | null {
  if (!cursor) return null;
  return Buffer.from(
    JSON.stringify({ t: cursor.createdAt.toISOString(), id: cursor.id, d: cursor.direction }),
    'utf8',
  ).toString('base64url');
}

function readCursor(value: unknown): OrderListCursor | null {
  if (!value || typeof value !== 'object' || !('t' in value) || !('id' in value) || !('d' in value)) return null;
  const { t, id, d } = value;
  if (typeof t !== 'string' || typeof id !== 'string' || !CURSOR_ID.test(id)) return null;
  if (d !== 'next' && d !== 'prev') return null;
  const createdAt = new Date(t);
  if (Number.isNaN(createdAt.getTime())) return null;
  return { createdAt, id, direction: d };
}

export function decodeOrderCursor(value: string): OrderListCursor {
  try {
    const cursor = readCursor(JSON.parse(Buffer.from(value, 'base64url').toString('utf8')));
    if (cursor) return cursor;
  } catch {
    // fall through
  }
  throw new BadRequestException({ code: 'invalid_cursor', message: 'The page cursor is not valid.' });
}
