import 'reflect-metadata';
import { HttpStatus, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';
import { HealthController } from '../modules/health/health.controller';
import { HealthService } from '../modules/health/health.service';

describe('HealthController', () => {
  let app: INestApplication;
  let mockReady = true;

  beforeAll(async () => {
    const mockHealthService: Partial<HealthService> = {
      getLiveness: () => ({
        status: 'ok',
        service: 'dental-crm-api',
        uptimeSec: 12,
        timestamp: '2026-12-03T10:00:00.000Z',
      }),
      getReadiness: async () => {
        if (!mockReady) {
          throw new (await import('../common/filters/http-exception.filter')).AppException(
            'SERVICE_UNAVAILABLE',
            'One or more backing services are unavailable.',
            HttpStatus.SERVICE_UNAVAILABLE,
          );
        }
        return {
          status: 'ready',
          checks: {
            db: { status: 'up', latencyMs: 2 },
            redis: { status: 'up', latencyMs: 1 },
            storage: { status: 'up', latencyMs: 4 },
          },
          timestamp: '2026-12-03T10:00:00.000Z',
        };
      },
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: HealthService, useValue: mockHealthService }],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health returns liveness ok', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('dental-crm-api');
  });

  it('GET /health/ready returns 200 when backing services are up', async () => {
    mockReady = true;
    const res = await request(app.getHttpServer()).get('/health/ready').expect(200);
    expect(res.body.status).toBe('ready');
    expect(res.body.checks.db.status).toBe('up');
  });

  it('GET /health/ready returns standardized 503 error when degraded', async () => {
    mockReady = false;
    const res = await request(app.getHttpServer()).get('/health/ready').expect(503);
    expect(res.body.statusCode).toBe(503);
    expect(res.body.code).toBe('SERVICE_UNAVAILABLE');
    expect(res.body.message).toBeTruthy();
  });
});
