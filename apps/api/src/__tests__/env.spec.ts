import { describe, expect, it } from 'vitest';
import { loadEnv } from '../config/env';

const VALID_BASE_ENV = {
  NODE_ENV: 'test',
  PORT: '4000',
  DATABASE_URL: 'postgresql://dental:secret@localhost:5432/dental_crm',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 'access-secret-at-least-16-chars',
  JWT_REFRESH_SECRET: 'refresh-secret-at-least-16-chars',
  TOTP_ENCRYPTION_KEY: '12345678901234567890123456789012',
  S3_ENDPOINT: 'http://localhost:9000',
  S3_BUCKET: 'dental-files',
  S3_ACCESS_KEY: 'minio',
  S3_SECRET_KEY: 'miniosecret',
};

describe('environment validation', () => {
  it('loads valid environment configuration', () => {
    const env = loadEnv(VALID_BASE_ENV);
    expect(env.PORT).toBe(4000);
    expect(env.S3_BUCKET).toBe('dental-files');
  });

  it('fails fast when required secrets or URLs are missing', () => {
    expect(() => loadEnv({ NODE_ENV: 'production' })).toThrow(/Invalid environment configuration/);
  });

  it('fails when TOTP encryption key is shorter than 32 chars', () => {
    expect(() => loadEnv({ ...VALID_BASE_ENV, TOTP_ENCRYPTION_KEY: 'too-short' })).toThrow(
      /TOTP_ENCRYPTION_KEY/,
    );
  });
});
