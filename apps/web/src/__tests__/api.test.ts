import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiRequest, getApiBaseUrl } from '../lib/api';

describe('web api base url helper', () => {
  const originalApiUrl = process.env.API_URL;
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    if (originalApiUrl === undefined) {
      delete process.env.API_URL;
    } else {
      process.env.API_URL = originalApiUrl;
    }
    globalThis.fetch = originalFetch;
  });

  it('defaults to internal docker api url on server when API_URL is unset', () => {
    delete process.env.API_URL;
    expect(getApiBaseUrl()).toBe('http://api:4000');
  });

  it('uses API_URL when configured', () => {
    process.env.API_URL = 'http://custom-api:4000';
    expect(getApiBaseUrl()).toBe('http://custom-api:4000');
  });

  it('returns null instead of throwing when a 200 response has an empty body', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    const res = await apiRequest<null>('/v1/patients/123/medical-history', {
      skipAuthRefresh: true,
    });
    expect(res).toBeNull();
  });

  it('returns undefined for 204 No Content responses', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    const res = await apiRequest<unknown>('/v1/prescriptions/123', {
      method: 'DELETE',
      skipAuthRefresh: true,
    });
    expect(res).toBeUndefined();
  });

  it('parses JSON bodies normally when present', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const res = await apiRequest<{ ok: boolean }>('/health', { skipAuthRefresh: true });
    expect(res).toEqual({ ok: true });
  });
});
