import 'reflect-metadata';
import { Controller, Get, type INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Permissions, Public } from '../common/auth/decorators';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { PermissionsGuard } from '../common/auth/permissions.guard';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';
import { signAccessToken } from '../common/security/jwt';
import { DbService } from '../db/db.service';

@Controller('test-rbac')
class TestRbacController {
  @Public()
  @Get('public')
  publicRoute() {
    return { ok: true };
  }

  @Get('authenticated')
  authenticatedRoute() {
    return { ok: true };
  }

  @Permissions('clinic:manage')
  @Get('owner-only')
  ownerOnlyRoute() {
    return { ok: true };
  }

  @Permissions('audit:read')
  @Get('audit')
  auditRoute() {
    return { ok: true };
  }
}

describe('JwtAuthGuard + PermissionsGuard', () => {
  let app: INestApplication;
  const accessSecret =
    process.env['JWT_ACCESS_SECRET'] ?? 'test-jwt-access-secret-at-least-32-chars';

  let mockRole: 'owner' | 'dentist' | 'accountant' = 'dentist';
  let mockActive = true;

  beforeAll(async () => {
    process.env['NODE_ENV'] = 'test';
    process.env['DATABASE_URL'] ??= 'postgresql://dental:test@localhost:5432/dental_crm';
    process.env['REDIS_URL'] ??= 'redis://localhost:6379';
    process.env['JWT_ACCESS_SECRET'] ??= accessSecret;
    process.env['JWT_REFRESH_SECRET'] ??= 'test-jwt-refresh-secret-at-least-32-chars';
    process.env['TOTP_ENCRYPTION_KEY'] ??= 'test-totp-key-at-least-32-characters!';
    process.env['S3_ENDPOINT'] ??= 'http://localhost:9000';
    process.env['S3_BUCKET'] ??= 'dental-files';
    process.env['S3_ACCESS_KEY'] ??= 'test';
    process.env['S3_SECRET_KEY'] ??= 'test';

    const mockDbService: Partial<DbService> = {
      withClinic: async (_clinicId, fn) => {
        const fakeTx = {
          select: () => ({
            from: () => ({
              innerJoin: () => ({
                where: () => ({
                  limit: async () =>
                    mockActive
                      ? [
                          {
                            userId: '11111111-1111-4111-8111-111111111111',
                            clinicId: '22222222-2222-4222-8222-222222222222',
                            role: mockRole,
                            email: `${mockRole}@clinic.local`,
                            sessionId: '33333333-3333-4333-8333-333333333333',
                          },
                        ]
                      : [],
                }),
              }),
            }),
          }),
        };
        return fn(fakeTx as never);
      },
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [TestRbacController],
      providers: [
        { provide: DbService, useValue: mockDbService },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: PermissionsGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  function makeToken(role: 'owner' | 'dentist' | 'accountant') {
    return signAccessToken(
      {
        sub: '11111111-1111-4111-8111-111111111111',
        clinicId: '22222222-2222-4222-8222-222222222222',
        role,
        email: `${role}@clinic.local`,
        sessionId: '33333333-3333-4333-8333-333333333333',
      },
      process.env['JWT_ACCESS_SECRET'] ?? accessSecret,
      '15m',
    );
  }

  it('allows @Public routes without a token', async () => {
    await request(app.getHttpServer()).get('/test-rbac/public').expect(200);
  });

  it('rejects unauthenticated requests to protected routes with 401', async () => {
    const res = await request(app.getHttpServer()).get('/test-rbac/authenticated').expect(401);
    expect(res.body.code).toBe('UNAUTHORIZED');
  });

  it('enforces role permissions across owner, dentist, and accountant', async () => {
    mockActive = true;

    mockRole = 'dentist';
    const dentistToken = makeToken('dentist');
    await request(app.getHttpServer())
      .get('/test-rbac/authenticated')
      .set('Authorization', `Bearer ${dentistToken}`)
      .expect(200);

    const denied = await request(app.getHttpServer())
      .get('/test-rbac/owner-only')
      .set('Authorization', `Bearer ${dentistToken}`)
      .expect(403);
    expect(denied.body.code).toBe('FORBIDDEN');

    mockRole = 'accountant';
    const accountantToken = makeToken('accountant');
    await request(app.getHttpServer())
      .get('/test-rbac/audit')
      .set('Authorization', `Bearer ${accountantToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .get('/test-rbac/owner-only')
      .set('Authorization', `Bearer ${accountantToken}`)
      .expect(403);

    mockRole = 'owner';
    const ownerToken = makeToken('owner');
    await request(app.getHttpServer())
      .get('/test-rbac/owner-only')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
  });

  it('rejects revoked or inactive sessions with 401 SESSION_REVOKED', async () => {
    mockActive = false;
    const token = makeToken('owner');
    const res = await request(app.getHttpServer())
      .get('/test-rbac/authenticated')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
    expect(res.body.code).toBe('SESSION_REVOKED');
  });
});
