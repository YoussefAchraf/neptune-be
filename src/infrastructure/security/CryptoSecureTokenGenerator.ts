/**
 * LAYER    infrastructure/security (ADAPTER)
 * ROLE     Implements ISecureTokenGenerator with node:crypto: 32 random bytes as base64url (43 chars) and their
 *          SHA-256 hex digest for storage. Used for refresh tokens and CSRF tokens (later: email links).
 * RULES    No home-made crypto: randomBytes + createHash only. Raw tokens are never logged.
 */
import { createHash, randomBytes } from 'node:crypto';
import type { ISecureTokenGenerator } from '../../domain/interfaces/ISecureTokenGenerator';

export class CryptoSecureTokenGenerator implements ISecureTokenGenerator {
  generate(): string {
    return randomBytes(32).toString('base64url');
  }

  hash(token: string): string {
    return createHash('sha256').update(token, 'utf8').digest('hex');
  }
}
