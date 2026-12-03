/**
 * LAYER    domain/interfaces (PORT - cross-cutting concern)
 * ROLE     Opaque random tokens (refresh tokens, CSRF tokens, later email links) and their storage hash.
 *          Implemented by infrastructure/security/CryptoSecureTokenGenerator.ts.
 * RULES    generate() returns base64url of 32 random bytes (43 chars); hash() is SHA-256 hex (64 chars).
 *          Only hashes are stored; raw tokens go to the client once.
 */
export interface ISecureTokenGenerator {
  generate(): string;
  hash(token: string): string;
}
