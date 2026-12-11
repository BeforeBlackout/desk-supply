import 'reflect-metadata';
import { BadRequestException, Controller, Get, Logger, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { configureApp } from '../src/configure-app.js';
import {
  accessLogLevel,
  errorCodeFromBody,
  errorCodeFromException,
  requestPath,
  resolveRequestId,
} from '../src/logging/access-log.js';
import { isSlowQuery, slowQueryEvent } from '../../../packages/data/src/slow-query.ts';

@Controller('probe')
class ProbeController {
  @Get()
  ok(): { ok: true } {
    return { ok: true };
  }

  @Get('bad')
  bad(): never {
    throw new BadRequestException({ code: 'coupon_invalid', message: 'That coupon does not apply.' });
  }
}

function loggedPath(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null || !('path' in value)) return undefined;
  return typeof value.path === 'string' ? value.path : undefined;
}

describe('access log', () => {
  it('keeps a well-formed request id and replaces anything else', () => {
    const generate = () => 'generated-id';
    expect(resolveRequestId('req.1-ok', generate)).toBe('req.1-ok');
    expect(resolveRequestId(undefined, generate)).toBe('generated-id');
    expect(resolveRequestId('', generate)).toBe('generated-id');
    expect(resolveRequestId('bad id', generate)).toBe('generated-id');
    expect(resolveRequestId('a@b', generate)).toBe('generated-id');
    expect(resolveRequestId('x'.repeat(129), generate)).toBe('generated-id');
  });

  it('maps status to a level and drops the query string', () => {
    expect(accessLogLevel(200)).toBe('log');
    expect(accessLogLevel(201)).toBe('log');
    expect(accessLogLevel(400)).toBe('warn');
    expect(accessLogLevel(422)).toBe('warn');
    expect(accessLogLevel(500)).toBe('error');
    expect(accessLogLevel(503)).toBe('error');
    expect(requestPath('/customers?email=ada@example.com')).toBe('/customers');
    expect(requestPath('/catalog')).toBe('/catalog');
    expect(requestPath('')).toBe('/');
  });

  it('keeps a string error code and ignores other bodies', () => {
    expect(errorCodeFromBody({ code: 'coupon_invalid', message: 'no' })).toBe('coupon_invalid');
    expect(errorCodeFromBody({ message: ['email must be an email'] })).toBeUndefined();
    expect(errorCodeFromBody({ code: '' })).toBeUndefined();
    expect(errorCodeFromBody('bad')).toBeUndefined();
    expect(errorCodeFromException(new BadRequestException({ code: 'invalid_cursor', message: 'no' }))).toBe(
      'invalid_cursor',
    );
    expect(errorCodeFromException(new Error('boom'))).toBeUndefined();
  });

  it('ignores a fast query and omits bound parameters', () => {
    expect(isSlowQuery(99)).toBe(false);
    expect(isSlowQuery(100)).toBe(true);
    expect(slowQueryEvent(99, 'select 1')).toBeUndefined();
    expect(slowQueryEvent(100, 'select 1')).toEqual({ durationMs: 100, query: 'select 1' });
    expect(slowQueryEvent(100, 'select 1')).not.toHaveProperty('params');
  });
});

describe('request id header', () => {
  let app: INestApplication;

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('echoes a valid id, replaces an invalid one, and logs the path without the query', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ProbeController],
    }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();

    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    const ok = await request(app.getHttpServer()).get('/probe?email=ada@example.com').set('X-Request-Id', 'shop.1');
    expect(ok.status).toBe(200);
    expect(ok.headers['x-request-id']).toBe('shop.1');

    const replaced = await request(app.getHttpServer()).get('/missing').set('X-Request-Id', 'not a valid id');
    expect(replaced.status).toBe(404);
    expect(replaced.headers['x-request-id']).toEqual(expect.any(String));
    expect(replaced.headers['x-request-id']).not.toBe('not a valid id');

    const bad = await request(app.getHttpServer()).get('/probe/bad');
    expect(bad.status).toBe(400);
    expect(bad.headers['x-request-id']).toEqual(expect.any(String));

    const requestLogs = [...log.mock.calls, ...warn.mock.calls].filter((call) => call[0] === 'request');
    expect(requestLogs).toEqual(
      expect.arrayContaining([
        [
          'request',
          expect.objectContaining({ requestId: 'shop.1', method: 'GET', path: '/probe', status: 200 }),
        ],
        ['request', expect.objectContaining({ method: 'GET', path: '/missing', status: 404 })],
        ['request', expect.objectContaining({ method: 'GET', path: '/probe/bad', status: 400, code: 'coupon_invalid' })],
      ]),
    );
    for (const call of requestLogs) {
      const path = loggedPath(call[1]);
      expect(path).toEqual(expect.any(String));
      expect(path).not.toContain('email');
      expect(path).not.toContain('?');
    }
  });
});
