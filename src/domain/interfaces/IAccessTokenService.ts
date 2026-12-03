/**
 * LAYER    domain/interfaces (PORT - cross-cutting concern)
 * ROLE     Short-lived access tokens (ADR 0002: <= 15 min, httpOnly cookie) without knowing the format.
 *          Implemented by infrastructure/security/JwtAccessTokenService.ts.
 * RULES    verify() never throws for a bad token: it returns null (expired, forged, malformed are all
 *          "not authenticated" to callers). The claims carry only what authorization needs - no PII.
 */
import type { PlatformRole } from '../constants/roles';

export interface IAccessTokenClaims {
  userId: string;
  platformRole: PlatformRole;
}

export interface IAccessTokenService {
  sign(claims: IAccessTokenClaims): string;
  verify(token: string): IAccessTokenClaims | null;
  /** Lifetime in seconds (the cookie maxAge mirrors it). */
  readonly ttlSeconds: number;
}
