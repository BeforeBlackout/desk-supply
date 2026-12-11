import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { HEALTH_CHECK } from '../../src/health/health.controller.js';
import { disconnectDb } from '../helpers/db.js';

describe('worker HTTP', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await disconnectDb();
  });

  it('boots the Nest app with no shopper routes', async () => {
    const response = await request(app.getHttpServer()).get('/');
    expect(response.status).toBe(404);
  });

  it('answers GET /health with ok when SELECT 1 succeeds', async () => {
    const response = await request(app.getHttpServer()).get('/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
  });
});

describe('worker health when SELECT 1 throws', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(HEALTH_CHECK)
      .useValue(async () => {
        throw new Error('database down');
      })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await disconnectDb();
  });

  it('answers 503 when SELECT 1 throws', async () => {
    const response = await request(app.getHttpServer()).get('/health');
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ ok: false });
  });
});
