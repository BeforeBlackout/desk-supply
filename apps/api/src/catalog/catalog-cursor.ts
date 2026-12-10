import { BadRequestException } from '@nestjs/common';
import type { CatalogCursor } from '@e-commerce/domain';

const CURSOR_ID = /^[A-Za-z0-9-]+$/;

export function encodeCursor(cursor: CatalogCursor | null): string | null {
  if (!cursor) return null;
  return Buffer.from(
    JSON.stringify({ p: cursor.unitNetMinor, id: cursor.id, d: cursor.direction }),
    'utf8',
  ).toString('base64url');
}

function readCursor(value: unknown): CatalogCursor | null {
  if (!value || typeof value !== 'object' || !('p' in value) || !('id' in value) || !('d' in value)) return null;
  const { p, id, d } = value;
  if (typeof p !== 'number' || !Number.isInteger(p) || p < 0) return null;
  if (typeof id !== 'string' || !CURSOR_ID.test(id)) return null;
  if (d !== 'next' && d !== 'prev') return null;
  return { unitNetMinor: p, id, direction: d };
}

export function decodeCursor(value: string): CatalogCursor {
  try {
    const cursor = readCursor(JSON.parse(Buffer.from(value, 'base64url').toString('utf8')));
    if (cursor) return cursor;
  } catch {
    // fall through
  }
  throw new BadRequestException({ code: 'invalid_cursor', message: 'The page cursor is not valid.' });
}
