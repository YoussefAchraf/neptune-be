import jwt from 'jsonwebtoken';
import { CryptoSecureTokenGenerator } from '../../src/infrastructure/security/CryptoSecureTokenGenerator';
import { JwtAccessTokenService } from '../../src/infrastructure/security/JwtAccessTokenService';

const SECRET = 'unit-test-only-secret-0123456789abcdef';

describe('JwtAccessTokenService', () => {
  const service = new JwtAccessTokenService(SECRET, 900);
  const claims = { userId: '00000000-0000-4000-8000-000000000001', platformRole: 'moderator' as const };

  it('round-trips the claims', () => {
    expect(service.verify(service.sign(claims))).toEqual(claims);
    expect(service.ttlSeconds).toBe(900);
  });

  it('returns null for a forged, foreign or malformed token', () => {
    const other = new JwtAccessTokenService('another-secret-0123456789abcdefghijk', 900);
    expect(service.verify(other.sign(claims))).toBeNull();
    expect(service.verify('not-a-jwt')).toBeNull();
    const unsigned = jwt.sign({ role: 'super_admin' }, '', { algorithm: 'none', subject: claims.userId, issuer: 'neptune' });
    expect(service.verify(unsigned)).toBeNull();
  });

  it('returns null for an expired token or an unknown role', () => {
    const expired = jwt.sign({ role: 'waterman' }, SECRET, { algorithm: 'HS256', subject: claims.userId, issuer: 'neptune', expiresIn: -10 });
    expect(service.verify(expired)).toBeNull();
    const badRole = jwt.sign({ role: 'root' }, SECRET, { algorithm: 'HS256', subject: claims.userId, issuer: 'neptune', expiresIn: 60 });
    expect(service.verify(badRole)).toBeNull();
  });
});

describe('CryptoSecureTokenGenerator', () => {
  const generator = new CryptoSecureTokenGenerator();

  it('generates 43-char base64url tokens, unique per call', () => {
    const a = generator.generate();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(generator.generate()).not.toBe(a);
  });

  it('hashes deterministically to 64 hex chars', () => {
    expect(generator.hash('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(generator.hash('abc')).toMatch(/^[0-9a-f]{64}$/);
  });
});
