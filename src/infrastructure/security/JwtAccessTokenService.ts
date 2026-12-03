/**
 * LAYER    infrastructure/security (ADAPTER)
 * ROLE     Implements IAccessTokenService with jsonwebtoken (HS256). The access token travels only in the
 *          httpOnly accessToken cookie (ADR 0002); its claims are the user id (sub) and the platform role.
 * RULES    Algorithm pinned on BOTH sign and verify (no "none", no algorithm confusion); issuer checked;
 *          secret received by constructor (config/env.ts validates its length) - never read from env here.
 *          verify() returns null for every failure: callers treat it as "not authenticated".
 */
import jwt from 'jsonwebtoken';
import type { PlatformRole } from '../../domain/constants/roles';
import { PLATFORM_ROLES } from '../../domain/constants/roles';
import type { IAccessTokenClaims, IAccessTokenService } from '../../domain/interfaces/IAccessTokenService';

const ALGORITHM = 'HS256';
const ISSUER = 'neptune';

function isPlatformRole(value: unknown): value is PlatformRole {
  return typeof value === 'string' && (PLATFORM_ROLES as readonly string[]).includes(value);
}

export class JwtAccessTokenService implements IAccessTokenService {
  constructor(
    private readonly secret: string,
    public readonly ttlSeconds: number,
  ) {}

  sign(claims: IAccessTokenClaims): string {
    return jwt.sign({ role: claims.platformRole }, this.secret, {
      algorithm: ALGORITHM,
      expiresIn: this.ttlSeconds,
      issuer: ISSUER,
      subject: claims.userId,
    });
  }

  verify(token: string): IAccessTokenClaims | null {
    try {
      const payload = jwt.verify(token, this.secret, { algorithms: [ALGORITHM], issuer: ISSUER });
      if (typeof payload !== 'object' || typeof payload.sub !== 'string' || !isPlatformRole(payload['role'])) return null;
      return { userId: payload.sub, platformRole: payload['role'] };
    } catch {
      return null;
    }
  }
}
