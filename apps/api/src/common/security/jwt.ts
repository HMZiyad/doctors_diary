import type { UserRole } from '@dental-crm/shared';
import jwt, { type SignOptions } from 'jsonwebtoken';

export interface AccessTokenPayload {
  sub: string;
  clinicId: string;
  role: UserRole;
  email: string;
  sessionId: string;
  typ: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  clinicId: string;
  sessionId: string;
  jti: string;
  typ: 'refresh';
}

export interface TwoFactorChallengePayload {
  sub: string;
  clinicId: string;
  typ: '2fa_challenge';
}

export interface PortalTokenPayload {
  sub: string;
  clinicId: string;
  sessionId: string;
  typ: 'portal';
}

export function parseTtlToMs(ttl: string): number {
  const match = /^(\d+)([smhd])$/i.exec(ttl.trim());
  if (!match) {
    throw new Error(`Unsupported TTL format: ${ttl}`);
  }
  const amount = Number(match[1]);
  const unit = match[2]?.toLowerCase();
  switch (unit) {
    case 's':
      return amount * 1000;
    case 'm':
      return amount * 60_000;
    case 'h':
      return amount * 3_600_000;
    case 'd':
      return amount * 86_400_000;
    default:
      throw new Error(`Unsupported TTL unit: ${unit}`);
  }
}

export function signAccessToken(
  payload: Omit<AccessTokenPayload, 'typ'>,
  secret: string,
  expiresIn: string,
): string {
  return jwt.sign({ ...payload, typ: 'access' }, secret, {
    expiresIn: expiresIn as SignOptions['expiresIn'],
  });
}

export function verifyAccessToken(token: string, secret: string): AccessTokenPayload {
  const decoded = jwt.verify(token, secret) as Partial<AccessTokenPayload>;
  if (
    decoded.typ !== 'access' ||
    typeof decoded.sub !== 'string' ||
    typeof decoded.clinicId !== 'string' ||
    typeof decoded.role !== 'string' ||
    typeof decoded.email !== 'string' ||
    typeof decoded.sessionId !== 'string'
  ) {
    throw new Error('Invalid access token claims');
  }
  return decoded as AccessTokenPayload;
}

export function signRefreshToken(
  payload: Omit<RefreshTokenPayload, 'typ'>,
  secret: string,
  expiresIn: string,
): string {
  return jwt.sign({ ...payload, typ: 'refresh' }, secret, {
    expiresIn: expiresIn as SignOptions['expiresIn'],
  });
}

export function verifyRefreshToken(token: string, secret: string): RefreshTokenPayload {
  const decoded = jwt.verify(token, secret) as Partial<RefreshTokenPayload>;
  if (
    decoded.typ !== 'refresh' ||
    typeof decoded.sub !== 'string' ||
    typeof decoded.clinicId !== 'string' ||
    typeof decoded.sessionId !== 'string' ||
    typeof decoded.jti !== 'string'
  ) {
    throw new Error('Invalid refresh token claims');
  }
  return decoded as RefreshTokenPayload;
}

export function signTwoFactorChallengeToken(
  payload: Omit<TwoFactorChallengePayload, 'typ'>,
  secret: string,
): string {
  return jwt.sign({ ...payload, typ: '2fa_challenge' }, secret, {
    expiresIn: '5m',
  });
}

export function verifyTwoFactorChallengeToken(
  token: string,
  secret: string,
): TwoFactorChallengePayload {
  const decoded = jwt.verify(token, secret) as Partial<TwoFactorChallengePayload>;
  if (
    decoded.typ !== '2fa_challenge' ||
    typeof decoded.sub !== 'string' ||
    typeof decoded.clinicId !== 'string'
  ) {
    throw new Error('Invalid 2FA challenge token');
  }
  return decoded as TwoFactorChallengePayload;
}

export function signPortalToken(
  payload: Omit<PortalTokenPayload, 'typ'>,
  secret: string,
  expiresIn = '7d',
): string {
  return jwt.sign({ ...payload, typ: 'portal' }, secret, {
    expiresIn: expiresIn as SignOptions['expiresIn'],
  });
}

export function verifyPortalToken(token: string, secret: string): PortalTokenPayload {
  const decoded = jwt.verify(token, secret) as Partial<PortalTokenPayload>;
  if (
    decoded.typ !== 'portal' ||
    typeof decoded.sub !== 'string' ||
    typeof decoded.clinicId !== 'string' ||
    typeof decoded.sessionId !== 'string'
  ) {
    throw new Error('Invalid portal token claims');
  }
  return decoded as PortalTokenPayload;
}
