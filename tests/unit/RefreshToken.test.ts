import { RefreshToken } from '../../src/domain/entities/RefreshToken';
import { AppError } from '../../src/domain/errors/AppError';

const now = new Date('2026-01-01T00:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
const base = {
  id: '00000000-0000-4000-8000-000000000001',
  userId: '00000000-0000-4000-9000-000000000001',
  familyId: '00000000-0000-4000-a000-000000000001',
  tokenHash: 'a'.repeat(64),
  now,
  ttlMs: 30 * DAY,
};

describe('RefreshToken entity', () => {
  it('is usable until it expires', () => {
    const token = RefreshToken.create(base);
    expect(token.expiresAt).toEqual(new Date(now.getTime() + 30 * DAY));
    expect(token.isUsable(now)).toBe(true);
    expect(token.isUsable(new Date(now.getTime() + 30 * DAY))).toBe(false);
  });

  it('is consumed by rotation or revocation and never usable again', () => {
    const rotated = RefreshToken.create(base);
    rotated.rotate(now);
    expect(rotated.isUsable(now)).toBe(false);
    expect(rotated.wasConsumed).toBe(true);

    const revoked = RefreshToken.create(base);
    revoked.revoke(now);
    revoked.revoke(new Date(now.getTime() + 1));
    expect(revoked.toProps().revokedAt).toEqual(now);
    expect(revoked.wasConsumed).toBe(true);
  });

  it('accepts only a SHA-256 hex hash and a positive lifetime', () => {
    expect(() => RefreshToken.create({ ...base, tokenHash: 'raw-token' })).toThrow(AppError);
    expect(() => RefreshToken.create({ ...base, ttlMs: 0 })).toThrow(AppError);
  });
});
