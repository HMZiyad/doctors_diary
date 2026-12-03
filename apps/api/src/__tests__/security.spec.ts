import { describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret, sha256Hex } from '../common/security/crypto';
import {
  parseTtlToMs,
  signAccessToken,
  signRefreshToken,
  signTwoFactorChallengeToken,
  verifyAccessToken,
  verifyRefreshToken,
  verifyTwoFactorChallengeToken,
} from '../common/security/jwt';
import { hashPassword, verifyPassword } from '../common/security/password';
import {
  buildOtpauthUrl,
  generateTotpCode,
  generateTotpSecret,
  verifyTotpCode,
} from '../common/security/totp';

describe('Phase 1 security utilities', () => {
  it('hashes and verifies passwords using scrypt', async () => {
    const hash = await hashPassword('DentalPass123!');
    expect(hash.startsWith('scrypt$')).toBe(true);
    expect(await verifyPassword('DentalPass123!', hash)).toBe(true);
    expect(await verifyPassword('WrongPass123!', hash)).toBe(false);
    expect(await verifyPassword('DentalPass123!', 'malformed')).toBe(false);
  });

  it('encrypts and decrypts TOTP secrets with AES-256-GCM', () => {
    const key = 'test-totp-encryption-key-at-least-32-chars';
    const secret = generateTotpSecret();
    const encrypted = encryptSecret(secret, key);

    expect(encrypted).not.toContain(secret);
    expect(decryptSecret(encrypted, key)).toBe(secret);
    expect(() => decryptSecret(encrypted, 'different-key-different-key-different-key')).toThrow();
    expect(sha256Hex('abc')).toHaveLength(64);
  });

  it('generates and verifies RFC 6238 TOTP codes across adjacent time steps', () => {
    const secret = 'JBSWY3DPEHPK3PXP';
    const now = 1_700_000_000_000;
    const currentCode = generateTotpCode(secret, now);
    const prevCode = generateTotpCode(secret, now - 30_000);
    const farCode = generateTotpCode(secret, now - 120_000);

    expect(currentCode).toMatch(/^\d{6}$/);
    expect(verifyTotpCode(secret, currentCode, 1, now)).toBe(true);
    expect(verifyTotpCode(secret, prevCode, 1, now)).toBe(true);
    expect(verifyTotpCode(secret, farCode, 1, now)).toBe(false);
    expect(verifyTotpCode(secret, 'not-6-digits', 1, now)).toBe(false);

    const url = buildOtpauthUrl({ secret, email: 'owner@smilecare.local' });
    expect(url).toContain('otpauth://totp/');
    expect(url).toContain(`secret=${secret}`);
  });

  it('signs and verifies access, refresh, and 2FA challenge JWTs', () => {
    const accessSecret = 'access-secret-minimum-16-chars';
    const refreshSecret = 'refresh-secret-minimum-16-chars';

    const access = signAccessToken(
      {
        sub: 'user-1',
        clinicId: 'clinic-1',
        role: 'owner',
        email: 'owner@clinic.local',
        sessionId: 'sess-1',
      },
      accessSecret,
      '15m',
    );
    const verifiedAccess = verifyAccessToken(access, accessSecret);
    expect(verifiedAccess.sub).toBe('user-1');
    expect(verifiedAccess.role).toBe('owner');
    expect(() => verifyRefreshToken(access, accessSecret)).toThrow();

    const refresh = signRefreshToken(
      { sub: 'user-1', clinicId: 'clinic-1', sessionId: 'sess-1', jti: 'jti-1' },
      refreshSecret,
      '7d',
    );
    const verifiedRefresh = verifyRefreshToken(refresh, refreshSecret);
    expect(verifiedRefresh.jti).toBe('jti-1');

    const challenge = signTwoFactorChallengeToken(
      { sub: 'user-1', clinicId: 'clinic-1' },
      accessSecret,
    );
    expect(verifyTwoFactorChallengeToken(challenge, accessSecret).sub).toBe('user-1');

    expect(parseTtlToMs('15m')).toBe(900_000);
    expect(parseTtlToMs('7d')).toBe(604_800_000);
  });
});
