import type { Request } from 'express';
import type { RequestMetadata } from '../auth/types';

export function extractRequestMetadata(req: Request & { id?: string }): RequestMetadata {
  const forwarded = req.headers['x-forwarded-for'];
  const rawIp =
    (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0])?.trim() ?? req.ip ?? null;

  return {
    ip: rawIp ? rawIp.slice(0, 64) : null,
    userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
    requestId:
      typeof req.id === 'string'
        ? req.id
        : typeof req.headers['x-request-id'] === 'string'
          ? req.headers['x-request-id']
          : null,
  };
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}
